// The winning goal with the admin's answers laid over Sportmonks' goals (spec/07 `S07.11`, `S07.18`,
// `S07.20`; #3965): a goal he gave to another man, or made an own goal by the other side, and the goal
// he ticked as the winner. Pure; stats/handSetStats.ts and admin/matchStatEdits.ts read and write them.

import type { ScoreRead } from "../matches/scoreReads";
import { goalsRead, winningGoal, type Goal } from "./sportmonksGoals";
import { WORKED_OUT } from "./sportmonksPlayerStats";
import type { SportmonksEvent } from "./sportmonksMatch";

/** The stat the winning goal is kept under. */
export const WINNING_GOAL = WORKED_OUT.winningGoal;

/** The admin's answer for one goal: the man he gave it to, an own goal by him where `ownGoal`. */
export type GoalAnswer = { eventId: number; to: number; ownGoal?: boolean };

/** A goal's scorer and whether it was an own goal, the admin's answer for it laid over Sportmonks':
 *  the man he gave it to, an own goal where he made it one (`S07.18`). Every place that names a
 *  goal's scorer reads it so (matches/movedGoalLines.ts, stats/dubiousGoals.ts). */
export function answeredScorer<Goal extends { eventId: number; playerId: number | null; ownGoal: boolean }>(goal: Goal, answers: readonly GoalAnswer[]): Goal {
  const answer = answers.find(({ eventId }) => eventId === goal.eventId);
  return answer === undefined ? goal : { ...goal, playerId: answer.to, ownGoal: answer.ownGoal === true };
}

/** The match's goals in the order the score went, each with the admin's answer laid over it
 *  (`answeredScorer`), and whether they fall short of its final score. */
export interface AnsweredGoals {
  goals: Goal[];
  short: boolean;
}

/** The match's goals read against `score` (`goalsRead`): at full time its final score, so a goal
 *  Sportmonks never sent leaves them short rather than throwing (#4579). */
export function goalsWithMoves(events: readonly SportmonksEvent[], score: ScoreRead, moves: readonly GoalAnswer[]): AnsweredGoals {
  const { goals, short } = goalsRead({ score, events });
  return { goals: goals.map((goal) => answeredScorer(goal, moves)), short: short !== null };
}

/** The side the goals put ahead at the end: null for a draw, and while they fall short of the final
 *  score, as the goals sent needn't give its winner (#4579). */
export function winnerOf({ goals, short }: AnsweredGoals): "home" | "away" | null {
  if (short) return null;
  const home = goals.filter(({ side }) => side === "home").length;
  return home * 2 === goals.length ? null : home * 2 > goals.length ? "home" : "away";
}

/** The winning goal: the goal the admin ticked (`ticked`, its event id) while its side won and it isn't
 *  an own goal, else the one that put the winners in front for good; null in a draw, while the goals are
 *  short, or for an own goal (`S07.11`, `S07.20`). */
export function winningGoalOf(answered: AnsweredGoals, ticked: number | null) {
  const winner = winnerOf(answered);
  if (winner === null) return null;
  const tick = answered.goals.find(({ eventId }) => eventId === ticked);
  return tick !== undefined && tick.side === winner && !tick.ownGoal ? tick : winningGoal(answered.goals, winner);
}

/** The man the winning goal (`winningGoalOf`) goes to, scored by the man the admin gave it to. */
export const winningScorer = (answered: AnsweredGoals, ticked: number | null): number | null => winningGoalOf(answered, ticked)?.playerId ?? null;
