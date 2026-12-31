import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { scoringStartRefusals, startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { formatLocked } from "../../../convex/rules/formatLock";
import { HOUR_MS } from "../../../convex/shared/time";
import { draftStarted, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { changeRules, holdGameweeks, playUpTo, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, CAT, COMMISSIONER, filledByHand, freshLeague, leagueRow, type TestConvex } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A gameweek is judged as the league stood at its deadline, whatever its squads hold later: one that
// passed before the league drafted counts for nothing (S04.53), and one scored with squads filled by
// hand still counts once they are emptied to hold a draft (S04.62).

/** How long after the league is made gameweek 1 kicks off. Each next gameweek kicks off a week on. */
const KICKS_OFF_IN = 2 * HOUR_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
let firstKickoff: number;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB, CAT] }));
  firstKickoff = Date.now() + KICKS_OFF_IN;
  await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
});

const playTo = async (gameweek: number) => {
  playUpTo(firstKickoff, gameweek);
  await t.run((ctx) => recordPassedDeadlines(ctx));
};
const results = async () => (await (await actingAs(t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId }))!.results.map(({ gameweek }) => gameweek);
const scoringStartView = async () => (await actingAs(t, COMMISSIONER)).query(api.gameweeks.scoringStart.ofLeague, { leagueId });
/** Every squad emptied, as the commissioner does to hold a draft. */
const emptied = () =>
  t.run(async (ctx) => {
    const held = await ctx.db.query("squadPlayers").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId)).collect();
    for (const { _id } of held) await ctx.db.delete("squadPlayers", _id);
  });

test("S04.62: gameweeks scored with squads filled by hand still count once every squad is emptied for a draft, and the format stays locked", async () => {
  await filledByHand(t, leagueId);
  await playTo(2);
  await emptied();

  expect(await results()).toEqual([1, 2]);
  await expectRefused(changeRules(t, leagueId, TOTAL_POINTS), formatLocked("headToHead"));
  expect((await scoringStartView()).stillToDraft).toBe(false);
});

test("S04.62: the draft held after them keeps the scoring start, and a gameweek passed while it ran counts for nothing", async () => {
  await (await actingAs(t, COMMISSIONER)).mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek: 1 });
  await filledByHand(t, leagueId);
  await playTo(2);
  await emptied();
  await expectRefused(
    (await actingAs(t, COMMISSIONER)).mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek: 5 }),
    scoringStartRefusals.fixed(1),
  );

  const teamIds = await t.run(async (ctx) => (await ctx.db.query("teams").withIndex("by_leagueId_and_number", (q) => q.eq("leagueId", leagueId)).collect()).map(({ _id }) => _id));
  await draftStarted(t, leagueId, teamIds, LIVE_DRAFT_ROUNDS);
  await playTo(3);
  // The draft ends: no pick left on its clock.
  await t.run(async (ctx) => {
    const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
    await ctx.db.patch("drafts", draft._id, { started: { ...draft.started!, rounds: 0 } });
  });
  expect(await t.run(async (ctx) => startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, Date.now()))).toBeNull();
  await playTo(4);
  expect((await leagueRow(t, leagueId))!.scoringStart).toBe(1);
  expect(await results()).toEqual([1, 2, 4]);
});

test("S04.53: gameweeks that passed with every squad empty still count for nothing once a squad is filled by hand", async () => {
  await playTo(2);
  await filledByHand(t, leagueId);
  expect(await results()).toEqual([]);
  expect(await changeRules(t, leagueId, TOTAL_POINTS)).toBe(3);

  await playTo(3);
  expect(await results()).toEqual([3]);
});
