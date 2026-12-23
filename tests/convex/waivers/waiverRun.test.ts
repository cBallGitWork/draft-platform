import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { claimFailedLetter } from "../../../convex/mail/waiverLetterWords";
import { MINUTE_MS } from "../../../convex/shared/time";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, rulesWith, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import type { Id } from "../../../convex/_generated/dataModel";
import { actingAs, ADMIN, eventsIn, ANN, BOB, CAT, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { nameOf, SQUAD } from "../../support/convex/lineupSquad.harness";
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

  test("a bid put in after the run time waits for the next run, its player still on waivers and nobody told he is free", async () => {
    const at = Date.now() + MINUTE_MS;
    await w.onWaivers([SAKA, PALMER], at);
    await (await actingAs(w.t, CAT)).mutation(api.scouting.shortlist.add, { leagueId: w.leagueId, playerCode: SAKA });
    vi.setSystemTime(at + 3 * MINUTE_MS);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    vi.setSystemTime(at + 4 * MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });

    expect(await w.squadCodes(w.annsTeam)).toContain(ANNS_FIRST_DROP);
    expect(await w.pending(ANN)).toHaveLength(1);
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "onWaivers" });
    expect((await w.lettersTo(CAT)).filter(({ subject }) => subject.includes("on your shortlist"))).toEqual([]);
    // Nobody bid for Palmer at all, so he is a free agent as ever.
    expect(await w.stateOf(PALMER)).toEqual({ kind: "freeAgent" });

    await w.runWaivers();
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.squadCodes(w.annsTeam)).not.toContain(ANNS_FIRST_DROP);
  });

  test("a bid put in after the run time never beats one in before it, whatever the bid order", async () => {
    const at = Date.now() + MINUTE_MS;
    await w.onWaivers([SAKA], at);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    vi.setSystemTime(at + 3 * MINUTE_MS);
    // Bob is above Ann in the order.
    await w.claim(BOB, SAKA);
    await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at });

    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
    expect(await w.pending(BOB)).toHaveLength(1);
    await w.runWaivers();
    expect(await w.pending(BOB)).toEqual([]);
    expect(await w.lettersTo(BOB)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "ahead" }));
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
