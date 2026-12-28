import type { QueryCtx } from "../../_generated/server";
import { eventLineText, GOAL_WORDS } from "../feed/sportmonksCommentary";
import { answeredScorer, type GoalAnswer } from "../feed/sportmonksWinningGoal";
import { movedGoalsOf } from "../../stats/handSetStats";
import { readMatchOf } from "../../stats/matchRecordReads";
import { FEED_TYPE, minuteOf, UNLISTED_NAME } from "./commentary";
import { heldOf, type StoredCommentary } from "./matchCommentary";

// A match's commentary with the admin's goal answers laid over its goal lines (spec/07 `S07.18`): a goal
// he gave to another man, or made an own goal by the other side, is that man's wherever the commentary
// is read, the match page's scorers and lines and the vidiprinter alike, as it is in the stats points
// are scored from (handSetStats.ts). The stored lines stay the feed's; each read lays the answers
// afresh, so a goal given back shows as Sportmonks sent it at once.

type Line = StoredCommentary["lines"][number];

/** The goal lines an answer can be laid over: the admin answers no own goal (admin/matchStatEdits.ts). */
const ANSWERABLE = new Set<string>([FEED_TYPE.goal, FEED_TYPE.penaltyGoal]);

/** The lines, each goal line the admin answered scored by the man he gave it to, an own goal by him
 *  where he made it one, and worded afresh with `nameOf`'s names; its assister stays, unless he is the
 *  man given it. */
export function withGoalAnswers(lines: readonly Line[], answers: readonly GoalAnswer[], nameOf: (playerCode: number) => string): Line[] {
  return lines.map((line) => {
    if (line.type === undefined || !ANSWERABLE.has(line.type) || !answers.some(({ eventId }) => eventId === line.sourceId)) return line;
    const scorerCode = line.playerCodes?.[0] ?? null;
    const scored = answeredScorer({ eventId: line.sourceId, playerId: scorerCode, ownGoal: false }, answers);
    const scorer = scored.playerId!;
    const type = scored.ownGoal ? FEED_TYPE.ownGoal : (line.type as typeof FEED_TYPE.goal | typeof FEED_TYPE.penaltyGoal);
    // Nobody assists his own goal (#4158).
    const sentAssister = line.playerCodes?.[1] ?? null;
    const assisterCode = sentAssister === scorer && !scored.ownGoal ? null : sentAssister;
    const assister = assisterCode === null ? null : nameOf(assisterCode);
    const minute = line.minute === undefined || line.minute === null ? null : minuteOf(line.minute, line.addedMinute ?? null);
    // A ruled assist is told after the words, never in them (sportmonksCommentary.ts).
    const said = GOAL_WORDS[type](nameOf(scorer), line.ruled === undefined ? assister : null);
    const playerCodes = assisterCode === null ? [scorer] : [scorer, assisterCode];
    return { ...line, type, playerCodes, text: eventLineText(minute, said, line.ruled, assister) };
  });
}

/** The match's stored commentary with the admin's goal answers laid over it (`withGoalAnswers`), each
 *  man named as the match's team sheet names him, as its lines are; null before its first read. */
export async function heldWithGoalAnswers(ctx: QueryCtx, fixtureCode: number): Promise<StoredCommentary | null> {
  const held = await heldOf(ctx, fixtureCode);
  if (held === null) return null;
  const answers = await movedGoalsOf(ctx, fixtureCode);
  if (answers.length === 0) return held;
  const men = (await readMatchOf(ctx, fixtureCode))?.men ?? [];
  const nameOf = (playerCode: number) => men.find(({ playerId }) => playerId === playerCode)?.name ?? UNLISTED_NAME;
  return { ...held, lines: withGoalAnswers(held.lines, answers, nameOf) };
}
