import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { STAT_CATALOGUE } from "../scoring/statCatalogueList";
import { GOAL_TYPES } from "../football/feed/sportmonksEventStats";
import { menToPick } from "../football/feed/sportmonksDubiousGoals";
import { SM_EVENT_TYPE } from "../football/feed/sportmonksIds";
import { fixtureByCode } from "../football/matches/fixtures";
import { inPremierLeague } from "../shared/competitions";
import { adminOf, refuse } from "../shared/leagueAccess";
import { rescoreLiveHolding } from "../shared/liveRescore";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { reopenGoal } from "../stats/dubiousGoals";
import { handSetFigureOf, movedGoalsOf, withGoalsMoved } from "../stats/handSetStats";
import { asRecord, GOALS } from "../stats/matchRecords";
import { matchRecordOf, readMatchOf, statusOf } from "../stats/matchRecordReads";
import { writeRecords, writeRows } from "../stats/matchRecordWrites";
import { matchStatEditRefusals } from "./matchStatEditWords";

// The admin setting a man's match stat by hand (spec/07 S07.13, S07.17, S07.19; #3877, part of #2194),
// or giving a goal to another man on its side (S07.18; #3964, part of #2335): his figure and his move
// are kept apart from the feed's (schema/matchStats.ts's matchStatEdits and movedGoals) and laid over
// every read (stats/handSetStats.ts), so they count in every league until he takes them back. Only the
// admin can, never a commissioner, and nobody once the match has locked: a man's points then change
// by the override (spec/14 S14.2).

const statArgs = { fixtureCode: v.number(), playerCode: v.number(), stat: v.string() };

/** The admin sets his `stat` in the match to `value`, standing over every later read (`S07.17`). */
export const setStat = mutation({
  args: { ...statArgs, value: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, playerCode, stat, value }) => {
    const by = await adminOf(ctx);
    if (!STAT_CATALOGUE.some((entry) => entry.stat === stat)) refuse(matchStatEditRefusals.notAStat);
    if (!Number.isInteger(value) || value < 0) refuse(matchStatEditRefusals.notAFigure);
    const row = await editableRecord(ctx, fixtureCode, playerCode);
    const figure = await handSetFigureOf(ctx, fixtureCode, playerCode, stat);
    const at = Date.now();
    if (figure === null) await ctx.db.insert("matchStatEdits", { fixtureCode, playerCode, stat, value, feed: row.stats[stat], by, at });
    else await ctx.db.patch("matchStatEdits", figure._id, { value, by, at });
    await writeHisStats(ctx, row, { ...row.stats, [stat]: value });
    return null;
  },
});

/** The admin clears his figure: the feed's, or full time's worked-out one, counts again (`S07.17`). */
export const clearStat = mutation({
  args: statArgs,
  returns: v.null(),
  handler: async (ctx, { fixtureCode, playerCode, stat }) => {
    await adminOf(ctx);
    const row = await editableRecord(ctx, fixtureCode, playerCode);
    const figure = (await handSetFigureOf(ctx, fixtureCode, playerCode, stat)) ?? refuse(matchStatEditRefusals.notSet);
    await ctx.db.delete("matchStatEdits", figure._id);
    const stats = { ...row.stats };
    if (figure.feed === undefined) delete stats[stat];
    else stats[stat] = figure.feed;
    await writeHisStats(ctx, row, stats);
    return null;
  },
});

const goalArgs = { fixtureCode: v.number(), eventId: v.number() };

/** The admin gives the goal to `playerCode`, on its scorer's side and on by then, so a goal moves
 *  from the man who has it to him; it stands over every later read until he gives it back (`S07.17`,
 *  `S07.18`). An own goal isn't one he can give so. */
export const moveGoal = mutation({
  args: { ...goalArgs, playerCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId, playerCode }) => {
    const by = await adminOf(ctx);
    const { match, goal, moved } = await editableGoal(ctx, fixtureCode, eventId);
    if (!menToPick(match, goal, null).some(({ man }) => man.playerId === playerCode)) refuse(matchStatEditRefusals.notOnBySide);
    if (moved?.to === playerCode) return null;
    const at = Date.now();
    if (moved === null) await ctx.db.insert("movedGoals", { fixtureCode, eventId, from: goal.playerId!, to: playerCode, by, at });
    else await ctx.db.patch("movedGoals", moved._id, { to: playerCode, by, at });
    await moveAGoal(ctx, fixtureCode, { from: moved?.to ?? goal.playerId!, to: playerCode });
    await reopenGoal(ctx, fixtureCode, eventId, at);
    return null;
  },
});

/** The admin gives the goal back to Sportmonks' scorer (`S07.17`, `S07.18`). */
export const giveGoalBack = mutation({
  args: goalArgs,
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId }) => {
    await adminOf(ctx);
    const { moved } = await editableGoal(ctx, fixtureCode, eventId);
    if (moved === null) return refuse(matchStatEditRefusals.notMoved);
    await ctx.db.delete("movedGoals", moved._id);
    await moveAGoal(ctx, fixtureCode, { from: moved.to, to: moved.from });
    await reopenGoal(ctx, fixtureCode, eventId, Date.now());
    return null;
  },
});

/** Refused where the match has locked (`S07.19`) or is in a gameweek test mode has finished (spec/20
 *  S20.47). */
async function refuseUneditable(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  // Only a Premier League gameweek is ever one of test mode's.
  await refuseTestGameweeks(ctx, [(await fixtureByCode(ctx, fixtureCode))?.gameweek]);
  if ((await statusOf(ctx, fixtureCode))?.state === "locked") refuse(matchStatEditRefusals.locked);
}

/** His record in the match, refused where he has none or it can't be changed. */
async function editableRecord(ctx: MutationCtx, fixtureCode: number, playerCode: number): Promise<Doc<"playerMatchStats">> {
  await refuseUneditable(ctx, fixtureCode);
  return (await matchRecordOf(ctx, fixtureCode, playerCode)) ?? refuse(matchStatEditRefusals.noRecord);
}

/** The goal as Sportmonks' newest read sent it, with the admin's move of it, null with none; refused
 *  for an own goal, a goal with no scorer named and a match that can't be changed. */
async function editableGoal(ctx: MutationCtx, fixtureCode: number, eventId: number) {
  await refuseUneditable(ctx, fixtureCode);
  const match = await readMatchOf(ctx, fixtureCode);
  const goal = match?.events.find(({ id }) => id === eventId);
  if (match === null || goal === undefined || !GOAL_TYPES.has(goal.typeId) || goal.typeId === SM_EVENT_TYPE.ownGoal || goal.playerId === null) {
    return refuse(matchStatEditRefusals.notAGoal);
  }
  const moved = (await movedGoalsOf(ctx, fixtureCode)).find((each) => each.eventId === eventId) ?? null;
  return { match, goal, moved };
}

/** A goal off `from`'s record and onto `to`'s. A hand-set goals figure of either's stands, as every
 *  write lays it over his record, and only its `feed` moves, so clearing it later gives the feed's
 *  goals with the move (`S07.17`). One with no record yet has the move from the match's next read. */
async function moveAGoal(ctx: MutationCtx, fixtureCode: number, { from, to }: { from: number; to: number }): Promise<void> {
  for (const [playerCode, moved] of [[from, -1], [to, 1]] as const) {
    const row = await matchRecordOf(ctx, fixtureCode, playerCode);
    if (row === null) continue;
    const figure = await handSetFigureOf(ctx, fixtureCode, playerCode, GOALS);
    if (figure !== null) await ctx.db.patch("matchStatEdits", figure._id, { feed: withGoalsMoved({ [GOALS]: figure.feed ?? 0 }, moved)[GOALS] });
    await writeHisStats(ctx, row, withGoalsMoved(row.stats, moved));
  }
}

/** His record written with `stats`, his season rows moved where the match is past full time, and the
 *  live scores of each league holding him asked for again: no other team's points move. */
async function writeHisStats(ctx: MutationCtx, row: Doc<"playerMatchStats">, stats: Record<string, number>): Promise<void> {
  const write = { competition: row.competition, records: [{ ...asRecord(row), stats }], held: new Map([[row.playerCode, row]]), state: row.state, byHand: true };
  // Still being played, no season row counts its records yet (livePrints.ts).
  if ((await statusOf(ctx, row.fixtureCode)) === null) await writeRows(ctx, write);
  else await writeRecords(ctx, write);
  if (inPremierLeague(row)) await rescoreLiveHolding(ctx, row.playerCode);
}
