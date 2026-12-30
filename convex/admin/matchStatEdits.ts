import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { STAT_CATALOGUE } from "../scoring/statCatalogueList";
import { GOAL_TYPES, isOwnGoal } from "../football/feed/sportmonksEventStats";
import { menToPick } from "../football/feed/sportmonksDubiousGoals";
import { fixtureByCode } from "../football/matches/fixtures";
import { inPremierLeague } from "../shared/competitions";
import { adminOf, refuse } from "../shared/leagueAccess";
import { rescoreLiveHolding } from "../shared/liveRescore";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { reopenGoal } from "../stats/dubiousGoals";
import { WINNING_GOAL, winnerOf } from "../football/feed/sportmonksWinningGoal";
import type { SportmonksEvent } from "../football/feed/sportmonksMatch";
import { answeredGoalsOf, assistTaken, clockNowOf, goalMovesOf, handSetFigureOf, heldAssistsOf, moveKeptFeed, sentAssisterOf, sportmonksAgrees, storeHandSetSteps, winningGoalTickOf, winningScorerOf, withGoalsMoved } from "../stats/handSetStats";
import { asRecord, ASSISTS, GOALS, OWN_GOALS } from "../stats/matchRecords";
import { handSetOf, isLocked, matchRecordOf, matchRecordsOf, readMatchOf, statusOf } from "../stats/matchRecordReads";
import { writeRecords, writeRows } from "../stats/matchRecordWrites";
import { matchStatEditRefusals } from "./matchStatEditWords";
import { statsHeld, tellStatEdit } from "./statEditLetters";

// The admin setting a man's match stat by hand (spec/07 S07.13, S07.17, S07.19; #3877, part of #2194),
// giving a goal to another man on its side or making it an own goal by the other side (S07.18; #3964,
// #3965, part of #2335), and ticking the winning goal (S07.11, S07.20; #3965): his figure, his move and
// his tick are kept apart from the feed's (schema/matchStats.ts's matchStatEdits, movedGoals and
// winningGoalTicks) and laid over
// every read (stats/handSetStats.ts), so they count in every league until he takes them back. Only the
// admin can, never a commissioner, and nobody once the match has locked: a man's points then change
// by the override (spec/14 S14.2).

/** The admin saves his figures for the man in the match, all of them or, one refused, none: each
 *  `value` standing over every later read, or, null, his figure for that stat cleared, so the feed's,
 *  or full time's worked-out one, counts again (`S07.17`). However many he saves, a league is told
 *  once (#4445). */
export const saveStats = mutation({
  args: { fixtureCode: v.number(), playerCode: v.number(), figures: v.array(v.object({ stat: v.string(), value: v.union(v.number(), v.null()) })) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, playerCode, figures }) => {
    const by = await adminOf(ctx);
    for (const { stat, value } of figures) {
      if (value === null) continue;
      if (!STAT_CATALOGUE.some((entry) => entry.stat === stat)) refuse(matchStatEditRefusals.notAStat);
      if (!Number.isInteger(value) || value < 0) refuse(matchStatEditRefusals.notAFigure);
    }
    const before = await statsHeld(ctx, fixtureCode);
    const row = await editableRecord(ctx, fixtureCode, playerCode);
    const stats = { ...row.stats };
    const minute = await clockNowOf(ctx, fixtureCode);
    for (const { stat, value } of figures) {
      const figure = await handSetFigureOf(ctx, fixtureCode, playerCode, stat);
      if (value === null) {
        if (figure === null) return refuse(matchStatEditRefusals.notSet);
        await ctx.db.delete("matchStatEdits", figure._id);
        if (figure.feed === undefined) delete stats[stat];
        else stats[stat] = figure.feed;
        continue;
      }
      const at = Date.now();
      if (figure === null) await ctx.db.insert("matchStatEdits", { fixtureCode, playerCode, stat, value, feed: stats[stat], by, at, minute });
      else await ctx.db.patch("matchStatEdits", figure._id, { value, by, at, minute });
      stats[stat] = value;
    }
    await writeHisStats(ctx, row, stats);
    await tellStatEdit(ctx, fixtureCode, before, by, figures.every(({ value }) => value === null) ? "statCleared" : "statSet");
    return null;
  },
});

/** Deletes every figure the admin set by hand in the match: it is to be replayed, and none of his
 *  figures from its first game is laid over the replay's reads (match/firstGame.ts, spec/05 S05.7). */
export async function dropHandSet(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  for (const figure of await handSetOf(ctx, fixtureCode)) await ctx.db.delete("matchStatEdits", figure._id);
}

const goalArgs = { fixtureCode: v.number(), eventId: v.number() };

/** The admin gives the goal to `playerCode`, on its scorer's side and on by then, so a goal moves
 *  from the man who has it to him; it stands over every later read until he gives it back (`S07.17`,
 *  `S07.18`). An own goal isn't one he can give so. */
export const moveGoal = mutation({
  args: { ...goalArgs, playerCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId, playerCode }) => {
    const by = await adminOf(ctx);
    const before = await statsHeld(ctx, fixtureCode);
    const answer = await editableGoal(ctx, fixtureCode, eventId);
    if (!menToPick(answer.match, answer.goal, null).some(({ man }) => man.playerId === playerCode)) refuse(matchStatEditRefusals.notOnBySide);
    await answerGoal(ctx, answer, { to: playerCode, ownGoal: false, by });
    await tellStatEdit(ctx, fixtureCode, before, by, "goalMoved");
    return null;
  },
});

/** The admin makes the goal an own goal by `playerCode`, a man on the other side who had been on by
 *  then, standing over every later read until he gives it back or gives it to a scorer again
 *  (`S07.17`, `S07.18`). An own goal is never the winning goal, so his tick comes off it (`S07.20`). */
export const makeOwnGoal = mutation({
  args: { ...goalArgs, playerCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId, playerCode }) => {
    const by = await adminOf(ctx);
    const before = await statsHeld(ctx, fixtureCode);
    const answer = await editableGoal(ctx, fixtureCode, eventId);
    if (!menToPick(answer.match, answer.goal, null, true).some(({ man }) => man.playerId === playerCode)) refuse(matchStatEditRefusals.notOnByOtherSide);
    const tick = await winningGoalTickOf(ctx, fixtureCode);
    if (tick?.eventId === eventId) await ctx.db.delete("winningGoalTicks", tick._id);
    await answerGoal(ctx, answer, { to: playerCode, ownGoal: true, by });
    await tellStatEdit(ctx, fixtureCode, before, by, "ownGoalMade");
    return null;
  },
});

/** The admin gives the goal back to Sportmonks' scorer, a goal again where he had made it an own goal
 *  (`S07.17`, `S07.18`). */
export const giveGoalBack = mutation({
  args: goalArgs,
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId }) => {
    const by = await adminOf(ctx);
    const before = await statsHeld(ctx, fixtureCode);
    const { match, goal, moved } = await editableGoal(ctx, fixtureCode, eventId);
    if (moved === null) return refuse(matchStatEditRefusals.notMoved);
    await ctx.db.delete("movedGoals", moved._id);
    await moveAGoal(ctx, fixtureCode, { playerCode: moved.to, stat: statOf(moved) }, { playerCode: goal.playerId!, stat: GOALS });
    await moveSentAssist(ctx, match, goal, moved, null);
    await reopenGoal(ctx, fixtureCode, eventId, Date.now());
    await giveWinningGoal(ctx, fixtureCode);
    await tellStatEdit(ctx, fixtureCode, before, by, "goalGivenBack");
    return null;
  },
});

/** The admin ticks the goal as the match's winning goal, which comes off the goal that had it
 *  (`S07.11`). Refused before full time, in a draw, for an own goal, his or Sportmonks' (`S07.20`), and
 *  for the losers' goal, as nobody gets it for a loss (`S07.11`). */
export const tickWinningGoal = mutation({
  args: goalArgs,
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId }) => {
    const by = await adminOf(ctx);
    const before = await statsHeld(ctx, fixtureCode);
    await refuseUneditable(ctx, fixtureCode);
    const match = await readMatchOf(ctx, fixtureCode);
    if (match === null || (await statusOf(ctx, fixtureCode)) === null) return refuse(matchStatEditRefusals.notFullTime);
    const answered = await answeredGoalsOf(ctx, match);
    const goal = answered.goals.find((each) => each.eventId === eventId);
    const winner = winnerOf(answered);
    if (goal === undefined || goal.playerId === null) refuse(matchStatEditRefusals.notAWinner);
    if (answered.short) refuse(matchStatEditRefusals.goalsShort);
    if (winner === null) refuse(matchStatEditRefusals.drawn);
    if (goal.ownGoal) refuse(matchStatEditRefusals.ownGoalWinner);
    if (goal.side !== winner) refuse(matchStatEditRefusals.losersGoal);
    const tick = await winningGoalTickOf(ctx, fixtureCode);
    if (tick === null) await ctx.db.insert("winningGoalTicks", { fixtureCode, eventId, by, at: Date.now() });
    else await ctx.db.patch("winningGoalTicks", tick._id, { eventId, by, at: Date.now() });
    await giveWinningGoal(ctx, fixtureCode);
    await tellStatEdit(ctx, fixtureCode, before, by, "winningGoalTicked");
    return null;
  },
});

const statOf = ({ ownGoal }: Pick<Doc<"movedGoals">, "ownGoal">) => (ownGoal === true ? OWN_GOALS : GOALS);

/** The admin's answer for the goal kept, to `to`, an own goal of his or a goal: it moves off the man who
 *  had it and onto him, its assist waits for the admin again, and the winning goal goes where the
 *  goals now give it. Giving it him the same way again changes nothing. */
async function answerGoal(
  ctx: MutationCtx,
  { match, goal, moved }: Awaited<ReturnType<typeof editableGoal>>,
  { to, ownGoal, by }: { to: number; ownGoal: boolean; by: string },
): Promise<void> {
  const { fixtureCode } = match;
  const eventId = goal.id;
  if (moved?.to === to && (moved.ownGoal === true) === ownGoal) return;
  const at = Date.now();
  const answer = { to, ownGoal: ownGoal || undefined, by, at };
  if (moved === null) await ctx.db.insert("movedGoals", { fixtureCode, eventId, from: goal.playerId!, ...answer });
  else await ctx.db.patch("movedGoals", moved._id, answer);
  const from = moved === null ? { playerCode: goal.playerId!, stat: GOALS } : { playerCode: moved.to, stat: statOf(moved) };
  await moveAGoal(ctx, fixtureCode, from, { playerCode: to, stat: statOf({ ownGoal }) });
  await moveSentAssist(ctx, match, goal, moved, answer);
  await reopenGoal(ctx, fixtureCode, eventId, at);
  await giveWinningGoal(ctx, fixtureCode);
}

/** The assist Sportmonks has for the goal, named on it or in a man's own stats (`sentAssisterOf`), off
 *  that man once the admin gives him the goal, and back on once he gives it to another or back: nobody
 *  has both (#4158, #4218). */
async function moveSentAssist(ctx: MutationCtx, match: Doc<"sportmonksMatches">, goal: SportmonksEvent, was: Answer | null, is: Answer | null): Promise<void> {
  const assister = sentAssisterOf(match, await heldAssistsOf(ctx, match), goal);
  const [had, has] = [assistTaken(was, assister), assistTaken(is, assister)];
  if (had !== has) await moveStat(ctx, match.fixtureCode, { playerCode: assister!, stat: ASSISTS }, has ? -1 : 1);
}

type Answer = Pick<Doc<"movedGoals">, "to" | "ownGoal">;

/** Each record of the match holding a winning goal, from full time, written with it as the admin's
 *  answers give it, so it moves from the man who had it to the one who has it now (`S07.11`). With none
 *  holding one, as during play, the goals aren't read at all: a goal still awaiting its score would
 *  throw (#4830). */
async function giveWinningGoal(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  const holding = (await matchRecordsOf(ctx, fixtureCode, "the winning goal's move")).filter((row) => row.stats[WINNING_GOAL] !== undefined);
  if (holding.length === 0) return;
  const winning = await winningScorerOf(ctx, fixtureCode);
  for (const row of holding) {
    const given = row.playerCode === winning ? 1 : 0;
    if (row.stats[WINNING_GOAL] !== given) await writeHisStats(ctx, row, { ...row.stats, [WINNING_GOAL]: given });
  }
}

/** Refused where the match has locked (`S07.19`) or is in a gameweek test mode has finished (spec/20
 *  S20.47). */
async function refuseUneditable(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  // Only a Premier League gameweek is ever one of test mode's.
  await refuseTestGameweeks(ctx, [(await fixtureByCode(ctx, fixtureCode))?.gameweek]);
  if (await isLocked(ctx, fixtureCode)) refuse(matchStatEditRefusals.locked);
}

/** His record in the match, refused where he has none or it can't be changed. */
async function editableRecord(ctx: MutationCtx, fixtureCode: number, playerCode: number): Promise<Doc<"playerMatchStats">> {
  await refuseUneditable(ctx, fixtureCode);
  return (await matchRecordOf(ctx, fixtureCode, playerCode)) ?? refuse(matchStatEditRefusals.noRecord);
}

/** The goal as Sportmonks' newest read sent it, with the admin's move of it, null with none or one
 *  dropped away; refused
 *  for an own goal, a goal with no scorer named and a match that can't be changed. */
async function editableGoal(ctx: MutationCtx, fixtureCode: number, eventId: number) {
  await refuseUneditable(ctx, fixtureCode);
  const match = await readMatchOf(ctx, fixtureCode);
  const goal = match?.events.find(({ id }) => id === eventId);
  if (match === null || goal === undefined || !GOAL_TYPES.has(goal.typeId) || isOwnGoal(goal) || goal.playerId === null) {
    return refuse(matchStatEditRefusals.notAGoal);
  }
  const moved = (await goalMovesOf(ctx, fixtureCode)).find((each) => each.eventId === eventId) ?? null;
  if (moved === null || !sportmonksAgrees(goal, moved)) return { match, goal, moved };
  // Sportmonks gives it to his man too, so his move counts no more and his next answer starts afresh (`S07.21`).
  await ctx.db.delete("movedGoals", moved._id);
  return { match, goal, moved: null };
}

type Scored = { playerCode: number; stat: string };

/** A goal, or an own goal (`stat`), off `from`'s record and onto `to`'s. A hand-set figure of either's
 *  for it stands, as every write lays it over his record, and only its `feed` moves, so clearing it
 *  later gives the feed's figure with the move (`S07.17`). One with no record yet has the move from the
 *  match's next read. */
async function moveAGoal(ctx: MutationCtx, fixtureCode: number, from: Scored, to: Scored): Promise<void> {
  await moveStat(ctx, fixtureCode, from, -1);
  await moveStat(ctx, fixtureCode, to, 1);
}

/** His `stat` moved `by` one, as `moveAGoal` moves each man's. */
async function moveStat(ctx: MutationCtx, fixtureCode: number, { playerCode, stat }: Scored, by: -1 | 1): Promise<void> {
  const row = await matchRecordOf(ctx, fixtureCode, playerCode);
  if (row === null) return;
  await moveKeptFeed(ctx, fixtureCode, playerCode, stat, by);
  await writeHisStats(ctx, row, withGoalsMoved(row.stats, { [stat]: by }));
}

/** His record written with `stats`, his season rows moved where the match is past full time, and the
 *  live scores of each league holding him asked for again: no other team's points move. A point
 *  movement it makes gets its line as a read's does (`S10.24`). */
async function writeHisStats(ctx: MutationCtx, row: Doc<"playerMatchStats">, stats: Record<string, number>): Promise<void> {
  const write = { competition: row.competition, records: [{ ...asRecord(row), stats }], held: new Map([[row.playerCode, row]]), state: row.state, byHand: true };
  const playing = (await statusOf(ctx, row.fixtureCode)) === null;
  if (inPremierLeague(row)) await storeHandSetSteps(ctx, { fixtureCode: row.fixtureCode, playing, ...write });
  // Still being played, no season row counts its records yet (livePrints.ts).
  if (playing) await writeRows(ctx, write);
  else await writeRecords(ctx, write);
  if (inPremierLeague(row)) await rescoreLiveHolding(ctx, row.playerCode);
}
