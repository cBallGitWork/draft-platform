// The winning goal with the admin's answers laid over Sportmonks' goals (spec/07 `S07.11`, `S07.18`,
// `S07.20`; #3965): a goal he gave to another man, or made an own goal by the other side, and the goal
// he ticked as the winner. Pure; stats/handSetStats.ts and admin/matchStatEdits.ts read and write them.

import { goalsOf, winningGoal, WORKED_OUT } from "./sportmonksPlayerStats";
import type { SportmonksEvent } from "./sportmonksMatch";

/** The stat the winning goal is kept under. */
export const WINNING_GOAL = WORKED_OUT.winningGoal;

/** The admin's answer for one goal: the man he gave it to, an own goal by him where `ownGoal`. */
type GoalAnswer = { eventId: number; to: number; ownGoal?: boolean };

/** The match's goals in the order the score went, each with the admin's answer laid over it: its scorer
 *  the man he gave it to, and an own goal where he made it one (`S07.18`). */
export function goalsWithMoves(events: readonly SportmonksEvent[], fixtureCode: number, moves: readonly GoalAnswer[]) {
  const moveOf = new Map(moves.map((move) => [move.eventId, move]));
  // As one still being played: the goals' own results give the score, all that is asked of them here.
  const score = { fixtureCode, state: "live", homeGoals: null, awayGoals: null, minutes: null } as const;
  return goalsOf({ score, events }).map((goal) => {
    const moved = moveOf.get(goal.eventId);
    return moved === undefined ? goal : { ...goal, playerId: moved.to, ownGoal: moved.ownGoal === true };
  });
}

/** The side the goals put ahead at the end, null for a draw. */
export function winnerOf(goals: readonly { side: "home" | "away" }[]): "home" | "away" | null {
  const home = goals.filter(({ side }) => side === "home").length;
  return home * 2 === goals.length ? null : home * 2 > goals.length ? "home" : "away";
}

/** The man the winning goal goes to: the goal the admin ticked (`ticked`, its event id) while its side
 *  won and it isn't an own goal, else the one that put the winners in front for good, each scored by
 *  the man he gave it to; null in a draw or for an own goal (`S07.11`, `S07.20`). */
export function winningScorer(goals: ReturnType<typeof goalsWithMoves>, ticked: number | null): number | null {
  const winner = winnerOf(goals);
  if (winner === null) return null;
  const tick = goals.find(({ eventId }) => eventId === ticked);
  const goal = tick !== undefined && tick.side === winner && !tick.ownGoal ? tick : winningGoal(goals, winner);
  return goal?.playerId ?? null;
}
