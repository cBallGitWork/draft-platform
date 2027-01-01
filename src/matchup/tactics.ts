import type { MatchupSide } from "../../convex/matchup/matchupShape";
import { inTenths } from "../../convex/scoring/values";
import type { TileMan } from "./PlayerTile";

// What a man's role and his team's instructions made of his points, in the matches his points
// count, and what a side's tactics made of its score (spec/10 S10.28): the one working the Stats
// view's columns and the head's Tactics figure share. A match the league overrode has neither line
// (matchupShape.ts), so adds nothing.

/** What the matches his points count make of `of`. */
export const countedSum = (man: TileMan, of: (match: TileMan["breakdown"][number]) => number) => man.breakdown.reduce((sum, match) => sum + (match.counted ? of(match) : 0), 0);
export const roleOf = (man: TileMan) => countedSum(man, (match) => match.role?.points ?? 0);
/** What his team's instructions added or took, so a row's figures add up to his points. */
export const instructionsOf = (man: TileMan) => countedSum(man, ({ instructions = [] }) => inTenths(instructions.reduce((sum, { points }) => sum + points, 0)));

/** A side's tactics: every role's and instruction's points over the men who count (S10.28), a bench
 *  man not on, a starter subbed off and a greyed match left out. Null, no figure, for the league's
 *  average and until one of its men has played; 0 from then while they have earned nothing. */
export function tacticsOf(side: MatchupSide): number | null {
  if (side.kind !== "team") return null;
  const counting = [...side.lineup.starters, ...side.lineup.bench].filter(({ counts }) => counts);
  if (!counting.some(({ status, points }) => points !== null || status.kind === "playing" || status.kind === "finished")) return null;
  return inTenths(counting.reduce((sum, man) => sum + roleOf(man) + instructionsOf(man), 0));
}
