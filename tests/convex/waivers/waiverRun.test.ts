import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { claimFailedLetter } from "../../../convex/mail/waiverLetterWords";
import { MINUTE_MS, SECOND_MS, startOfMinute } from "../../../convex/shared/time";
import { firstRunsAt } from "../../../convex/waivers/runsAhead";
import { claimRefusals } from "../../../convex/waivers/waiverClaims";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { firstRunFrom } from "../../../convex/waivers/waiverTimes";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, rulesWith, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import type { Id } from "../../../convex/_generated/dataModel";
import { actingAs, ADMIN, eventsIn, ANN, BOB, CAT, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { nameOf, SQUAD } from "../../support/convex/lineupSquad.harness";
import { leagueHomeOf, waiversOf } from "../../support/convex/screenReads.harness";
import { ANNS_FIRST_DROP, ANNS_SECOND_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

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
    await changeEveryRules(w.t, w.leagueId, () => rulesWith({ squad: { ...HELD_FIRST_RULES.squad, size: { minimum: 11, maximum: SQUAD.length } } }));
    await w.onWaivers([SAKA, PALMER]);
    await w.claim(ANN, SAKA);
    await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
    await w.runWaivers();

    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.lettersTo(ANN)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "limits" }));
  });

  test("a claim for a player who has left the Premier League since fails, saying so", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await playerLeaves(w.t, SAKA);
    await w.runWaivers();

    expect(await w.squadCodes(w.bobsTeam)).not.toContain(SAKA);
    const gone = claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "playerGone" });
    expect(await w.lettersTo(BOB)).toContainEqual(gone);
    expect(gone.body).toContain(`${nameOf(SAKA)} has left the Premier League, so he couldn't join your squad.`);
  });

  test("S20.37: a claim for a player marked left since fails the same way, the drop kept, though the feed still sends him", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await playerLeaves(w.t, SAKA, { left: true });
    await w.runWaivers();

    const squad = await w.squadCodes(w.annsTeam);
    expect(squad).not.toContain(SAKA);
    expect(squad).toContain(ANNS_FIRST_DROP);
    expect(await w.lettersTo(ANN)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: nameOf(ANNS_FIRST_DROP), why: "playerGone" }));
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

    const won = { subject: `${TEAM_2} won the bid for ${nameOf(SAKA)}`, body: `${displayNameOf(BOB)} won ${nameOf(SAKA)} for ${TEAM_2} with a bid.` }; // one-home-ok: pins the exact words a manager reads
    expect(await w.lettersTo(CAT)).toContainEqual(won);
    expect(await w.lettersTo(ANN)).toContainEqual(won);
    const ahead = claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" });
    const dropGone = claimFailedLetter({ playerName: nameOf(PALMER), dropName: nameOf(ANNS_FIRST_DROP), why: "dropGone" });
    expect(await w.lettersTo(ANN)).toEqual(expect.arrayContaining([ahead, dropGone]));
    expect(await w.lettersTo(CAT)).not.toContainEqual(ahead);
    expect(ahead.body).toBe(`Another team was ahead of you in the bid order for ${nameOf(SAKA)}. The bid is off and your squad hasn't changed.`); // one-home-ok: pins the exact words a manager reads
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
      subject: `${TEAM_1} won the bid for ${nameOf(SAKA)}`, // one-home-ok: pins the exact words a manager reads
      body: `${displayNameOf(ANN)} won ${nameOf(SAKA)} for ${TEAM_1} with a bid and dropped ${nameOf(ANNS_FIRST_DROP)}. He's released, and bids on him settle in at least 24 hours.`, // one-home-ok: pins the exact words a manager reads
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

  test("S15.3: a claim's letter says the player dropped has left the Premier League, never that bids on him settle", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await playerLeaves(w.t, ANNS_FIRST_DROP);
    await w.runWaivers();

    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} won the bid for ${nameOf(SAKA)}`, // one-home-ok: pins the exact words a manager reads
      body: `${displayNameOf(ANN)} won ${nameOf(SAKA)} for ${TEAM_1} with a bid and dropped ${nameOf(ANNS_FIRST_DROP)}. He has left the Premier League.`, // one-home-ok: pins the exact words a manager reads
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

  /** The league's next run time, a whole minute, and the one after it; Saka on waivers for both. */
  const runTimes = async () => {
    const { runs } = HELD_FIRST_RULES.waivers;
    const at = firstRunFrom(runs, Date.now())!;
    await w.onWaivers([SAKA]);
    // League home names each match's two clubs.
    await w.t.run((ctx) => ctx.db.insert("clubs", { code: 2, name: "Chelsea", shortName: "CHE" }));
    return { at, after: firstRunFrom(runs, at + 1)! };
  };
  const makeRun = (at: number) => w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });
  /** When Bob is told his bid settles, by Claims and by Home, on a screen that judges by the minute's start. */
  const toldBob = async () => {
    const minute = startOfMinute(Date.now());
    const { yours } = await leagueHomeOf(await actingAs(w.t, BOB), w.leagueId, minute);
    const { waiverRuns: runs, laterWaiverRuns: laterRuns, deadlines: gameweeks, underWay, waiversRanAt: ranAt, delayedWaiverRun: delayedRun } = yours!;
    return { claims: (await w.pending(BOB, minute))[0].run?.at, home: firstRunsAt({ runs, laterRuns, gameweeks, underWay, ranAt, delayedRun }, minute)(-Infinity)?.at };
  };
  const lateLetter = claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "late" });

  test.each([
    [0, true],
    [30, true],
    [59, true],
    [60, false],
    [180, false],
  ])("S08.39 a bid put in %i seconds after the run time, before the run is made, settles at the run its manager is told; in time: %s", async (seconds, inTime) => {
    const { at } = await runTimes();
    vi.setSystemTime(at + seconds * SECOND_MS);
    await w.claim(BOB, SAKA);
    expect(await toldBob()).toEqual({ claims: at, home: at });

    vi.setSystemTime(at + 4 * MINUTE_MS);
    await makeRun(at);
    expect(await w.pending(BOB)).toEqual([]);
    expect((await w.stateOf(SAKA)).kind).toBe(inTime ? "owned" : "freeAgent");
    expect((await w.lettersTo(BOB)).filter(({ subject }) => subject === lateLetter.subject)).toEqual(inTime ? [] : [expect.objectContaining(lateLetter)]);
  });

  test("S08.39 a late bid's player is a free agent straight after the run, his shortlisters told and the late bidder's drop kept, and he can be signed at once", async () => {
    const { at } = await runTimes();
    await (await actingAs(w.t, CAT)).mutation(api.scouting.shortlist.add, { leagueId: w.leagueId, playerCode: SAKA });
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await makeRun(at);

    expect(await w.squadCodes(w.annsTeam)).toContain(ANNS_FIRST_DROP);
    expect((await w.lettersTo(CAT)).filter(({ subject }) => subject.includes("on your shortlist"))).toHaveLength(1);
    expect(await w.lettersTo(ANN)).toContainEqual(expect.objectContaining(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "late" })));
    await w.pickUp(ANN, SAKA, ANNS_FIRST_DROP);
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
  });

  test("S08.39 a late bid on a player another team wins in time ends at that run, whatever the bid order, its manager told another team was ahead", async () => {
    const { at } = await runTimes();
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    // Bob is above Ann in the order.
    await w.claim(BOB, SAKA);
    await makeRun(at);

    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.pending(BOB)).toEqual([]);
    expect(await w.lettersTo(BOB)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" }));
  });

  test("S08.39 a late bid on a player whose 24 hours aren't up stays in for his own run, and wins him there", async () => {
    const { at, after } = await runTimes();
    await w.onWaivers([PALMER], at + SECOND_MS);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.claim(BOB, PALMER);
    expect((await toldBob()).claims).toBe(after);
    await makeRun(at);
    expect(await w.pending(BOB)).toHaveLength(1);

    vi.setSystemTime(after);
    await makeRun(after);
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  });

  test("S08.39 a run made within its own minute is past at once: a player due in it takes no more bids, and one still waiting is told the next run", async () => {
    const { at, after } = await runTimes();
    await w.onWaivers([PALMER], at + SECOND_MS);
    vi.setSystemTime(at + 5 * SECOND_MS);
    await makeRun(at);
    vi.setSystemTime(at + 30 * SECOND_MS);
    await expect(w.claim(BOB, SAKA)).rejects.toThrow(claimRefusals.notOnWaivers(nameOf(SAKA)));
    await w.claim(BOB, PALMER);
    expect(await toldBob()).toEqual({ claims: after, home: after });
    expect((await waiversOf(await actingAs(w.t, BOB), w.leagueId, at)).runs[0].at).toBe(after);
  });

  test("S08.39 a run still failing is the one its bids are told however late, and one never made is forgotten", async () => {
    const { at, after } = await runTimes();
    await w.claim(BOB, SAKA);
    vi.setSystemTime(at + 40 * MINUTE_MS);
    expect(await toldBob()).toEqual({ claims: after, home: after });
    await w.t.mutation(internal.waivers.waiverRunRetries.runFailed, { leagueId: w.leagueId, at, error: "broken" });
    expect(await toldBob()).toEqual({ claims: at, home: at });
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
