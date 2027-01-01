import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { LINEUP_DUE_BEFORE_DEADLINE_MS } from "../../../convex/lineup/lineupLimits";
import { lineupDueAt } from "../../../convex/lineup/lineupDueAt";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { KICKS_OFF_IN, holdGameweeks, setUsed } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ADMIN, COMMISSIONER, actingAs, addManager, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { holdSquad, NEXT, SAKA } from "../../support/convex/lineupSquad.harness";

// Continue's lineup step (#526; spec/12, The frame): "from 24 hours before each gameweek's deadline
// until the deadline, Continue takes him to his Tactics tab, ... until he opens Tactics that
// gameweek. A manager with no team in the league has no lineup step" (Craig, 1 Nov 2026).

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  // Filled by hand, so the league isn't still to draft (`S05.106`; stillToDraft.test.ts).
  await holdSquad(t, leagueId, annsTeam, [SAKA]);
});

/** Whether `email`'s lineup is due now, as the top bar judges the times `isDue` sends at its minute. */
const isDue = async (email: string) => lineupDueAt(await (await actingAs(t, email)).query(api.lineup.lineupDue.isDue, { leagueId }), Date.now());
/** `email` opens the Tactics tab, showing `gameweek` (the next, unless a test says). */
const opensTactics = async (email: string, gameweek = NEXT) => (await actingAs(t, email)).mutation(api.lineup.lineupDue.openedTactics, { leagueId, gameweek });
/** The next gameweek's league deadline, as holdGameweeks sets its kickoff, under the first rules. */
const nextDeadline = () => Date.now() + KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS;
const clockTo = (time: number) => vi.advanceTimersByTime(time - Date.now());
/** The gameweek ANN's team last opened Tactics in, null before any (t.run gives undefined back as null). */
const openedIn = () => t.run(async (ctx) => (await ctx.db.get("teams", annsTeam))!.tacticsOpenedInGameweek ?? null);

describe("whether his lineup is due", () => {
  test("not before the 24 hours ahead of the deadline", async () => {
    const deadline = nextDeadline();
    expect(await isDue(ANN)).toBe(false);
    clockTo(deadline - LINEUP_DUE_BEFORE_DEADLINE_MS - MINUTE_MS);
    expect(await isDue(ANN)).toBe(false);
  });

  test("inside them, before he opens Tactics", async () => {
    clockTo(nextDeadline() - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await isDue(ANN)).toBe(true);
  });

  test("not once he has opened Tactics that gameweek, on any device", async () => {
    clockTo(nextDeadline() - LINEUP_DUE_BEFORE_DEADLINE_MS);
    await opensTactics(ANN);
    expect(await isDue(ANN)).toBe(false);
  });

  test("opening Tactics earlier in the same gameweek counts too", async () => {
    const deadline = nextDeadline();
    await opensTactics(ANN);
    clockTo(deadline - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await isDue(ANN)).toBe(false);
  });

  test("not after the deadline, and again inside the next gameweek's 24 hours though he opened it the last", async () => {
    const deadline = nextDeadline();
    clockTo(deadline - MINUTE_MS);
    expect(await isDue(ANN)).toBe(true);
    await opensTactics(ANN);
    clockTo(deadline);
    expect(await isDue(ANN)).toBe(false);
    clockTo(deadline + WEEK_MS - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await isDue(ANN)).toBe(true);
  });

  test("inside the 24 hours before the first deadline to come, where the next gameweek is wholly postponed and has none", async () => {
    await t.run(async (ctx) => {
      const [match] = (await ctx.db.query("fixtures").collect()).filter(({ gameweek }) => gameweek === NEXT);
      await ctx.db.patch("fixtures", match._id, { kickoff: null });
    });
    const deadline = nextDeadline() + WEEK_MS;
    clockTo(deadline - LINEUP_DUE_BEFORE_DEADLINE_MS - MINUTE_MS);
    expect(await isDue(ANN)).toBe(false);
    clockTo(deadline - HOUR_MS);
    expect(await isDue(ANN)).toBe(true);
    await opensTactics(ANN);
    expect(await isDue(ANN)).toBe(false);
  });

  test("not for a deadline past the last gameweek the league plays, where that one is wholly postponed", () => {
    const now = Date.now();
    const times = { deadlines: [{ gameweek: 1, deadline: now - WEEK_MS }, { gameweek: 2, deadline: null }, { gameweek: 3, deadline: now + HOUR_MS }], openedIn: null };
    expect(lineupDueAt({ ...times, lastGameweek: 3 }, now)).toBe(true);
    expect(lineupDueAt({ ...times, lastGameweek: 2 }, now)).toBe(false);
  });

  test("never for someone with no team in the league, or signed out", async () => {
    clockTo(nextDeadline() - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await isDue(COMMISSIONER)).toBe(false);
    expect(await isDue(ADMIN)).toBe(false);
    expect(await t.query(api.lineup.lineupDue.isDue, { leagueId })).toBeNull();
  });

  test("UI-088 (spec/12 The frame: no team, no lineup step): two hours before the deadline, the commissioner with no team has nothing due while his manager does", async () => {
    clockTo(nextDeadline() - 2 * HOUR_MS);
    expect(await isDue(ANN)).toBe(true);
    expect(await (await actingAs(t, COMMISSIONER)).query(api.lineup.lineupDue.isDue, { leagueId })).toBeNull();
  });

  test("its times take no minute, so a minute passing reads nothing again: only the judging moves on (#2005)", async () => {
    const before = await (await actingAs(t, ANN)).query(api.lineup.lineupDue.isDue, { leagueId });
    clockTo(nextDeadline() - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await (await actingAs(t, ANN)).query(api.lineup.lineupDue.isDue, { leagueId })).toEqual(before);
    expect(lineupDueAt(before, Date.now() - MINUTE_MS)).toBe(false);
    expect(lineupDueAt(before, Date.now())).toBe(true);
  });

  test("afresh for a new manager of a vacated team, who has opened nothing", async () => {
    clockTo(nextDeadline() - LINEUP_DUE_BEFORE_DEADLINE_MS);
    await opensTactics(ANN);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await addManager(t, leagueId, BOB, annsTeam);
    expect(await isDue(BOB)).toBe(true);
  });
});

describe("opening Tactics", () => {
  test("keeps the gameweek a save now is from on his team", async () => {
    await opensTactics(ANN);
    expect(await openedIn()).toBe(NEXT);
  });

  test("a tab showing a gameweek whose deadline has since passed keeps nothing, and refuses nothing", async () => {
    const deadline = nextDeadline();
    clockTo(deadline);
    await opensTactics(ANN, NEXT);
    expect(await openedIn()).toBeNull();
    clockTo(deadline + WEEK_MS - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await isDue(ANN)).toBe(true);
  });

  test("keeps no gameweek but the next open one", async () => {
    await opensTactics(ANN, NEXT + 1);
    expect(await openedIn()).toBeNull();
  });

  test("keeps nothing once the season is over", async () => {
    clockTo(nextDeadline() + (PL_GAMEWEEKS - NEXT) * WEEK_MS);
    await opensTactics(ANN, PL_GAMEWEEKS + 1);
    expect(await openedIn()).toBeNull();
  });

  test("keeps nothing once the last gameweek of a league that ends early has begun (spec/13)", async () => {
    await setUsed(t, leagueId, PL_GAMEWEEKS, false);
    clockTo(nextDeadline() + (PL_GAMEWEEKS - 1 - NEXT) * WEEK_MS);
    await opensTactics(ANN, PL_GAMEWEEKS);
    expect(await openedIn()).toBeNull();
  });

  test("is refused for someone running no team in the league, and keeps nothing", async () => {
    await expectRefused(opensTactics(COMMISSIONER), refusals.runsNoTeam);
    expect(await openedIn()).toBeNull();
  });
});
