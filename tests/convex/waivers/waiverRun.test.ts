import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { claimFailedLetter } from "../../../convex/mail/waiverLetterWords";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { HOUR_MS, MINUTE_MS, SECOND_MS, startOfMinute, WEEK_MS } from "../../../convex/shared/time";
import { firstRunsAt } from "../../../convex/shared/runsAhead";
import { claimRefusals } from "../../../convex/waivers/waiverClaims";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { FIRST_RUN_WITHIN_MS, firstRunFrom } from "../../../convex/waivers/waiverTimes";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, rulesWith, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import type { Id } from "../../../convex/_generated/dataModel";
import { actingAs, ADMIN, eventsIn, ANN, BOB, CAT, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { nameOf, SQUAD } from "../../support/convex/lineupSquad.harness";
import { cardActionOf, leagueHomeOf, waiversOf } from "../../support/convex/screenReads.harness";
import { everyJobRuns, expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, ANNS_SECOND_DROP, NEXT, PALMER, RICE, runTimeAt, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// The waiver run (#1198, spec/08 Waivers and free agency): at the league's run times it takes
// every player whose 24 hours are up in the waiver order, a winner going to the bottom; a claim
// breaking the squad's limits is refused; a player nobody claims is a free agent after; the league
// gets a letter for each claim that succeeds, and a failed one goes only to its manager, saying why.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
});

describe("a run", () => {
  test("takes only players whose 24 hours are up; one nobody claims is a free agent straight after", async () => {
    await w.onWaivers([SAKA]);
    await w.onWaivers([PALMER], Date.now() + WAIVER_MS);
    await w.claim(BOB, PALMER);
    await w.runWaivers();

    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
    expect(await w.pending(BOB)).toHaveLength(1);
  });

  test("runs once for each run time", async () => {
    vi.setSystemTime(Date.now() + MINUTE_MS);
    const at = Date.now();
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });
    await w.onWaivers([PALMER], at);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
  });

  test("a claim that would break the squad's limits is refused", async () => {
    await w.onWaivers([SAKA, PALMER]);
    await w.claim(ANN, SAKA);
    await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
    // Her squad is full only since she put them in.
    await changeEveryRules(w.t, w.leagueId, () => rulesWith({ squad: { ...HELD_FIRST_RULES.squad, size: { minimum: 11, maximum: SQUAD.length } } }));
    await w.runWaivers();

    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.lettersTo(ANN)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "limits" }));
  });

  test("each claim a team makes in one run is judged on the squad its earlier ones left, the men dropped gone from it", async () => {
    await w.onWaivers([SAKA, PALMER, RICE]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await w.claim(ANN, PALMER);
    await w.claim(ANN, RICE, ANNS_SECOND_DROP);
    // Her squad is full only since she put them in.
    await changeEveryRules(w.t, w.leagueId, () => rulesWith({ squad: { ...HELD_FIRST_RULES.squad, size: { minimum: 11, maximum: SQUAD.length } } }));
    await w.runWaivers();

    const kept = SQUAD.filter((code) => code !== ANNS_FIRST_DROP && code !== ANNS_SECOND_DROP);
    expect((await w.squadCodes(w.annsTeam)).sort()).toEqual([...kept, SAKA, RICE].sort());
    expect(await w.lettersTo(ANN)).toContainEqual(claimFailedLetter({ playerName: nameOf(PALMER), dropName: null, why: "limits" }));
  });

  test("a team gone from the league takes its claims with it, and the player it bid for is a free agent", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await w.t.run((ctx) => ctx.db.delete("teams", w.bobsTeam));
    await w.runWaivers();

    expect(await w.t.run((ctx) => ctx.db.query("waiverClaims").collect())).toEqual([]);
    expect(await w.t.run((ctx) => ctx.db.query("waiverPlayers").collect())).toEqual([]);
    expect(await w.squadCodes(w.bobsTeam)).toEqual([]);
  });

  test("a claim for a player who has left the Premier League since fails, saying so", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await playerLeaves(w.t, SAKA);
    await w.runWaivers();

    expect(await w.squadCodes(w.bobsTeam)).not.toContain(SAKA);
    const gone = claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "playerGone" });
    expect(await w.lettersTo(BOB)).toContainEqual(gone);
    expect(gone.body).toContain("He has left the Premier League, so he couldn't join your squad."); // one-home-ok: pins the exact words a manager reads
  });
});

describe("the letters", () => {
  test("a won player's new manager hears nothing of a position he lost before he joined (#1615)", async () => {
    await w.hasLostCentreBack(SAKA);
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await w.runWaivers();

    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    expect(await w.positionWarningsTo(BOB)).toEqual([]);
  });

  test("the league gets one for each claim that succeeds; a failed one goes only to its manager, saying why", async () => {
    await w.onWaivers([SAKA, PALMER]);
    await w.claim(ANN, SAKA);
    await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
    await w.claim(BOB, SAKA);
    // Ann drops the player she named before the run.
    await (await actingAs(w.t, ANN)).mutation(api.waivers.waivers.drop, { leagueId: w.leagueId, playerCode: ANNS_FIRST_DROP });
    await w.runWaivers();

    const won = { subject: `${TEAM_2} signed ${nameOf(SAKA)} with a bid`, body: `${displayNameOf(BOB)} signed ${nameOf(SAKA)} for ${TEAM_2} with a bid.` }; // one-home-ok: pins the exact words a manager reads
    expect(await w.lettersTo(CAT)).toContainEqual(won);
    expect(await w.lettersTo(ANN)).toContainEqual(won);
    const ahead = claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" });
    const dropGone = claimFailedLetter({ playerName: nameOf(PALMER), dropName: nameOf(ANNS_FIRST_DROP), why: "dropGone" });
    expect(await w.lettersTo(ANN)).toEqual(expect.arrayContaining([ahead, dropGone]));
    expect(await w.lettersTo(CAT)).not.toContainEqual(ahead);
    expect(ahead.body).toBe("Another team was ahead of you in the bid order. The bid is off and your squad hasn't changed."); // one-home-ok: pins the exact words a manager reads
    expect(dropGone.body).toContain(`${nameOf(ANNS_FIRST_DROP)} was no longer in your squad to drop.`);
  });

  const assignSaka = async (teamId: Id<"teams">) =>
    (await actingAs(w.t, ADMIN)).mutation(api.squads.squads.assign, { leagueId: w.leagueId, playerCode: SAKA, teamId });

  test("a claim for a player his own earlier claim won goes quietly, with no letter (#1465, S08.5)", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await w.claim(ANN, SAKA, ANNS_SECOND_DROP);
    await w.runWaivers();

    const squad = await w.squadCodes(w.annsTeam);
    expect(squad).toEqual(expect.arrayContaining([SAKA, ANNS_SECOND_DROP]));
    expect(squad).not.toContain(ANNS_FIRST_DROP);
    expect(await w.pending(ANN)).toEqual([]);
    expect((await w.lettersTo(ANN)).map(({ body }) => body).join(" ")).not.toContain("ahead of you");
  });

  test("a claim for a player the commissioner has put in his squad goes quietly, with no letter (#1465)", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await assignSaka(w.bobsTeam);
    await w.runWaivers();

    expect(await w.pending(BOB)).toEqual([]);
    expect(await w.lettersTo(BOB)).not.toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" }));
  });

  test("a claim for a player the commissioner has put in another team's squad still fails as another team's", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await assignSaka(w.catsTeam);
    await w.runWaivers();

    expect(await w.lettersTo(BOB)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" }));
  });

  test("a claim with a drop names who went, and files both as squad moves", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await w.runWaivers();

    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} signed ${nameOf(SAKA)} with a bid`, // one-home-ok: pins the exact words a manager reads
      body: `${displayNameOf(ANN)} signed ${nameOf(SAKA)} for ${TEAM_1} with a bid and dropped ${nameOf(ANNS_FIRST_DROP)}. He's released, and bids on him settle in at least 24 hours.`, // one-home-ok: pins the exact words a manager reads
    });
    expect((await eventsIn(w.t, w.leagueId)).slice(-2)).toMatchObject([
      { kind: "playerDropped", playerCode: ANNS_FIRST_DROP, teamId: w.annsTeam, toWaivers: true },
      { kind: "playerClaimed", playerCode: SAKA, teamId: w.annsTeam, by: ANN },
    ]);
    const { transactions } = await (await actingAs(w.t, ANN)).query(api.squads.teamTransactions.ofMyTeam, { leagueId: w.leagueId });
    // The team's tab lists the claim as one row, naming who went under Out (#1031).
    expect(transactions).toContainEqual(expect.objectContaining({ kind: "claimed", playerCode: SAKA, dropped: expect.objectContaining({ playerCode: ANNS_FIRST_DROP }) }));
    expect(transactions.some((move) => move.kind === "dropped")).toBe(false);
  });

  test("a claim with a drop is one letter to each, unread by the manager who won it too, as the run made it", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    const before = new Set((await w.t.run((ctx) => ctx.db.query("letters").collect())).map(({ _id }) => _id));
    await w.runWaivers();

    const filed = (await w.t.run((ctx) => ctx.db.query("letters").collect())).filter(({ _id }) => !before.has(_id));
    const hers = filed.filter(({ to }) => to === ANN);
    expect(hers).toHaveLength(1);
    expect(hers[0]).not.toHaveProperty("readAt");
    expect(filed.filter(({ to }) => to === CAT)).toHaveLength(1);
  });

  test("S15.3: a claim's letter says the player dropped has left the Premier League, never that bids on him settle", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await playerLeaves(w.t, ANNS_FIRST_DROP);
    await w.runWaivers();

    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} signed ${nameOf(SAKA)} with a bid`, // one-home-ok: pins the exact words a manager reads
      body: `${displayNameOf(ANN)} signed ${nameOf(SAKA)} for ${TEAM_1} with a bid and dropped ${nameOf(ANNS_FIRST_DROP)}. He has left the Premier League.`, // one-home-ok: pins the exact words a manager reads
    });
  });
});

describe("reverse table order", () => {
  /** Total points, gameweek NEXT over with Ann on 30, Cat on 40, Bob on 50 and the fourth team on
   *  60: Ann is bottom, though the reverse of the draft order would put Bob first. */
  beforeEach(async () => {
    await changeRules(w.t, w.leagueId, TOTAL_POINTS);
    await w.gameweekEnds(NEXT);
    const points = new Map([
      [w.annsTeam, 30],
      [w.catsTeam, 40],
      [w.bobsTeam, 50],
    ]);
    await w.t.run(async (ctx) => {
      for (const teamId of w.teams) {
        await ctx.db.insert("finalScores", { leagueId: w.leagueId, gameweek: NEXT, teamId, points: points.get(teamId) ?? 60, fixtureCodes: [NEXT], storedAt: Date.now() });
      }
    });
  });

  test("the bottom of the table first, two teams claiming the same player; a winner goes to the bottom for the rest of the run", async () => {
    await w.onWaivers([SAKA, PALMER]);
    for (const email of [BOB, ANN]) {
      await w.claim(email, SAKA);
      await w.claim(email, PALMER);
    }
    await w.runWaivers();

    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });

  const orderNow = async () => (await waiversOf(await actingAs(w.t, BOB), w.leagueId)).teams.map(({ teamId }) => teamId);
  const byTable = () => [w.annsTeam, w.catsTeam, w.bobsTeam, ...w.teams.filter((team) => ![w.annsTeam, w.catsTeam, w.bobsTeam].includes(team))];

  test("S03.11 a switch to rotating starts from the table's order as it stood at the deadline, and a run keeps it for good", async () => {
    await changeRules(w.t, w.leagueId, { ...TOTAL_POINTS, waivers: { ...TOTAL_POINTS.waivers, order: "rotating" } });
    await w.gameweekEnds(NEXT + 1);
    // Claims reads the order by the hour, so it shows the switch an hour on.
    vi.setSystemTime(Date.now() + HOUR_MS);
    expect(await orderNow()).toEqual(byTable());

    // Cat wins, so Ann stays above Bob only by the table: the reverse of the draft order has Bob first.
    await w.onWaivers([SAKA]);
    await w.claim(CAT, SAKA);
    await w.runWaivers();
    const catLast = [...byTable().filter((team) => team !== w.catsTeam), w.catsTeam];
    expect(await orderNow()).toEqual(catLast);
    await w.gameweekEnds(NEXT + 2);
    vi.setSystemTime(Date.now() + HOUR_MS);
    expect(await orderNow()).toEqual(catLast);
  });

  test("S03.16 S08.18: with Bob and Cat level on 40, the Table has Cat, who drafted later, above Bob, and Cat still bids before Bob", async () => {
    await w.t.run(async (ctx) => {
      const bobs = await ctx.db.query("finalScores").filter((q) => q.eq(q.field("teamId"), w.bobsTeam)).unique();
      await ctx.db.patch("finalScores", bobs!._id, { points: 40 });
    });
    const bob = await actingAs(w.t, BOB);
    const table = (await bob.query(api.table.leagueTable.ofLeague, { leagueId: w.leagueId })).table.map(({ teamId }) => teamId);
    expect(table).toEqual([w.catsTeam, w.bobsTeam, w.annsTeam]);

    const view = await waiversOf(bob, w.leagueId);
    expect(view.teams.map(({ teamId }) => teamId)).toEqual([w.annsTeam, w.catsTeam, w.bobsTeam]);
    expect(view.teams.map(({ tablePlace }) => tablePlace)).toEqual([3, 1, 2]);
  });

  test("rotating from the start never looks at the table: the reverse of the draft order", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, waivers: { ...rules.waivers, order: "rotating" } }));
    expect(await orderNow()).toEqual(w.teams.toReversed());
  });

  test("a winner stays at the bottom until the next gameweek ends", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA);
    await w.runWaivers();

    await w.onWaivers([PALMER]);
    await w.claim(ANN, PALMER);
    await w.claim(CAT, PALMER);
    await w.runWaivers();
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.catsTeam });

    await w.gameweekEnds(NEXT + 1);
    await w.onWaivers([RICE]);
    await w.claim(CAT, RICE);
    await w.claim(ANN, RICE);
    await w.runWaivers();
    expect(await w.stateOf(RICE)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
  });
});

describe("rotating", () => {
  test("starts from the reverse of the draft order, two teams claiming the same player, and whoever last won stays at the bottom across gameweeks", async () => {
    await changeRules(w.t, w.leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, order: "rotating" } }));
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA);
    await w.claim(BOB, SAKA);
    await w.runWaivers();
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });

    await w.gameweekEnds(NEXT);
    await w.onWaivers([PALMER]);
    await w.claim(BOB, PALMER);
    await w.claim(ANN, PALMER);
    await w.runWaivers();
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
  });
});

describe("a run the cron starts late", () => {
  test("takes players by its run time: one whose 24 hours end after it waits for the next run", async () => {
    const at = Date.now() + MINUTE_MS;
    await w.onWaivers([SAKA], at);
    await w.onWaivers([PALMER], at + MINUTE_MS);
    await w.claim(BOB, PALMER);
    vi.setSystemTime(at + 4 * MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });

    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
    expect(await w.pending(BOB)).toHaveLength(1);
  });

  /** The league's next run time, a whole minute, and the one after it; Saka on waivers for both, and
   *  a run on record before them. */
  const runTimes = async () => {
    const { runs } = HELD_FIRST_RULES.waivers;
    const at = firstRunFrom(runs, Date.now())!;
    await makeRun(Date.now());
    await w.onWaivers([SAKA]);
    // League home names each match's two clubs.
    await w.t.run((ctx) => ctx.db.insert("clubs", { code: 2, name: "Chelsea", shortName: "CHE" }));
    return { at, after: firstRunFrom(runs, at + 1)! };
  };
  const makeRun = (at: number) => w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });
  const cronLooks = async () => {
    await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, { leagueId: w.leagueId });
    await everyJobRuns(w.t);
  };
  /** The next run as each screen names it to Bob, judging by the minute's start: his bid's row and the
   *  runs panel on Claims, League home, and Saka's card, with whether it says bids have closed. */
  const toldBob = async () => {
    const bob = await actingAs(w.t, BOB);
    const minute = startOfMinute(Date.now());
    const { yours } = await leagueHomeOf(bob, w.leagueId, minute);
    const { waiverRuns: runs, laterWaiverRuns: laterRuns, deadlines: gameweeks, runState } = yours!;
    const card = await cardActionOf(bob, w.leagueId, SAKA, minute);
    return {
      rows: (await w.pending(BOB, minute)).map(({ run }) => run?.at),
      panel: (await waiversOf(bob, w.leagueId, minute)).runs[0].at,
      home: firstRunsAt({ runs, laterRuns, gameweeks, ...runState }, minute)(-Infinity)?.at,
      card: card.kind === "claim" ? { at: card.firstRun?.at, closed: card.closed } : card.kind,
    };
  };
  const closed = claimRefusals.closed(nameOf(SAKA));

  test.each([0, 30, 59])("S08.39 a bid put in %i seconds after the run time, within its minute, counts", async (seconds) => {
    const { at } = await runTimes();
    vi.setSystemTime(at + seconds * SECOND_MS);
    await w.claim(BOB, SAKA);
    expect(await toldBob()).toEqual({ rows: [at], panel: at, home: at, card: { at, closed: false } });

    vi.setSystemTime(at + 4 * MINUTE_MS);
    await makeRun(at);
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });

  test.each([60, 180, 40 * 60, 3 * 60 * 60])("S08.39 a bid put in %i seconds after the run time is refused while the run is still to be made, and every screen names that run until it is", async (seconds) => {
    const { at, after } = await runTimes();
    await w.claim(BOB, SAKA);
    vi.setSystemTime(at + seconds * SECOND_MS);
    await expectRefused(w.claim(CAT, SAKA), closed);
    expect(await toldBob()).toEqual({ rows: [at], panel: at, home: at, card: { at, closed: true } });

    // However late, the cron still makes it, with the bid put in in time.
    await cronLooks();
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
    expect(await toldBob()).toEqual({ rows: [], panel: after, home: after, card: "drop" });
  });

  test("S08.39 a player nobody bid on in time is a free agent straight after the run, and the team refused can sign him", async () => {
    const { at } = await runTimes();
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await expectRefused(w.claim(BOB, SAKA), closed);
    await cronLooks();
    expect((await toldBob()).card).toBe("pickUp");
    await w.pickUp(BOB, SAKA);
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });

  test("S08.39 while the run is late, a player whose 24 hours weren't up at its time still takes a bid, for his own run", async () => {
    const { at, after } = await runTimes();
    await w.onWaivers([PALMER], at + SECOND_MS);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.claim(BOB, PALMER);
    expect((await toldBob()).rows).toEqual([after]);
    expect(await cardActionOf(await actingAs(w.t, BOB), w.leagueId, PALMER)).toMatchObject({ firstRun: { at: after }, closed: false });
    await makeRun(at);
    expect(await w.pending(BOB)).toHaveLength(1);

    vi.setSystemTime(after);
    await makeRun(after);
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });

  test("S08.39 a bid put in in time can still be changed, ranked and withdrawn while the run is late", async () => {
    const { at } = await runTimes();
    const { leagueId } = w;
    await w.onWaivers([PALMER]);
    const first = await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    const second = await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    const ann = await actingAs(w.t, ANN);
    await ann.mutation(api.waivers.waiverClaims.changeDrop, { leagueId, claimId: second, dropCode: ANNS_SECOND_DROP });
    await ann.mutation(api.waivers.waiverClaims.rank, { leagueId, claimIds: [second, first] });
    await ann.mutation(api.waivers.waiverClaims.withdraw, { leagueId, claimId: first });
    await makeRun(at);

    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    expect(await w.squadCodes(w.annsTeam)).toContain(ANNS_FIRST_DROP);
  });

  test("S08.39 a run made within its own minute is past at once: a player due in it takes no more bids, and one still waiting is told the next run", async () => {
    const { at, after } = await runTimes();
    await w.onWaivers([PALMER], at + SECOND_MS);
    vi.setSystemTime(at + 5 * SECOND_MS);
    await makeRun(at);
    vi.setSystemTime(at + 30 * SECOND_MS);
    await expectRefused(w.claim(BOB, SAKA), claimRefusals.notOnWaivers(nameOf(SAKA)));
    await w.claim(BOB, PALMER);
    expect(await toldBob()).toEqual({ rows: [after], panel: after, home: after, card: "pickUp" });
  });

  test("S08.39 a league with no run on record owes only one that has just come: past that, the cron, the refusal and the screens all look to the next", async () => {
    const { runs } = HELD_FIRST_RULES.waivers;
    const at = firstRunFrom(runs, Date.now())!;
    await w.onWaivers([SAKA]);
    vi.setSystemTime(at + FIRST_RUN_WITHIN_MS - MINUTE_MS);
    await expectRefused(w.claim(BOB, SAKA), closed);
    vi.setSystemTime(at + FIRST_RUN_WITHIN_MS);
    await w.claim(BOB, SAKA);
    await cronLooks();
    expect((await w.pending(BOB))[0].run?.at).toBe(firstRunFrom(runs, at + 1));
  });

  test("S08.39 where the site's timed jobs are off no run is on its way, so bids stay open for the next", async () => {
    const { at, after } = await runTimes();
    vi.stubEnv(TIMED_JOBS_SETTING, "");
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.claim(BOB, SAKA);
    expect(await toldBob()).toEqual({ rows: [after], panel: after, home: after, card: { at: after, closed: false } });
  });

  test("S08.39 S08.11 a run the cron will only skip closes no bids: its time fell in a gameweek's lock, over before the cron looked", async () => {
    const { at } = await runTimes();
    const { runs } = HELD_FIRST_RULES.waivers;
    // The first of the run times after gameweek NEXT's deadline, its last match over a minute later.
    const deadline = (await waiversOf(await actingAs(w.t, BOB), w.leagueId)).windowShuts!.at;
    await makeRun(at);
    const inLock = firstRunFrom(runs, deadline)!;
    vi.setSystemTime(inLock + MINUTE_MS);
    await w.t.run((ctx) => recordPassedDeadlines(ctx));
    await w.matchIs(NEXT, "fullTime");
    await w.t.run(async (ctx) => {
      for (const score of await ctx.db.query("matchScores").collect()) await ctx.db.patch("matchScores", score._id, { fullTimeAt: Date.now() });
    });
    await w.onWaivers([SAKA], deadline);
    vi.setSystemTime(inLock + 2 * MINUTE_MS);

    await w.claim(BOB, SAKA);
    const next = firstRunFrom(runs, inLock + 1)!;
    expect(await toldBob()).toEqual({ rows: [next], panel: next, home: next, card: { at: next, closed: false } });
    await cronLooks();
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "onWaivers" });
  });

  test("S08.39 S08.34 a run time already gone when the change that brings it in took effect is never due", async () => {
    await runTimes();
    const deadline = (await waiversOf(await actingAs(w.t, BOB), w.leagueId)).windowShuts!.at;
    // Two hours before the deadline: from it on, the latest of the changed run times come.
    const gone = deadline - 2 * HOUR_MS;
    await changeRules(w.t, w.leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs: [runTimeAt(gone)] } }));
    vi.setSystemTime(gone - MINUTE_MS);
    await makeRun(gone - MINUTE_MS);
    vi.setSystemTime(deadline + MINUTE_MS);
    await w.t.run((ctx) => recordPassedDeadlines(ctx));
    await w.matchIs(NEXT, "fullTime");
    await w.onWaivers([SAKA]);
    vi.setSystemTime(deadline + HOUR_MS);

    await w.claim(BOB, SAKA);
    const next = gone + WEEK_MS;
    expect(await toldBob()).toEqual({ rows: [next], panel: next, home: next, card: { at: next, closed: false } });
    await cronLooks();
    expect(await w.pending(BOB)).toHaveLength(1);
  });

  test("a claim's drop starts its 24 hours at the run's time, so the next day's run can take him (#1481)", async () => {
    const at = Date.now() + MINUTE_MS;
    await w.onWaivers([SAKA], at);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });

    const next = at + WAIVER_MS;
    await w.claim(BOB, ANNS_FIRST_DROP);
    vi.setSystemTime(next + MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at: next });
    expect(await w.stateOf(ANNS_FIRST_DROP)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });
});
