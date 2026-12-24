// Whether a lineup may stand for auto-subs (autoSubs.ts), and whether a sub leaves it any further
// from legal (spec/05, Auto-subs). Pure.

import { OUT_OF_POSITION, STARTER_COUNT, lineupProblems, type Lineup, type LineupProblem, type PlayerPositions, type RulesInMode } from "./lineup";

/** Whether `after` has a problem `before` hadn't, or any further from legal: a limit missed by more
 *  players. */
export function isWorse(after: LineupProblem[], before: LineupProblem[]): boolean {
  const shortfalls = new Map(before.map((problem) => [problemKey(problem), shortfall(problem)]));
  return after.some((problem) => shortfall(problem) > (shortfalls.get(problemKey(problem)) ?? 0));
}

/** The same problem before and after a sub: per area, or line, for a limit. */
const problemKey = (problem: LineupProblem): string =>
  "area" in problem ? `${problem.kind}/${problem.area}` : "line" in problem ? `${problem.kind}/${problem.line}` : problem.kind;

/** How many players a problem is from legal. */
function shortfall(problem: LineupProblem): number {
  switch (problem.kind) {
    case "belowMinimum":
    case "lineBelowMinimum":
      return problem.minimum - problem.starterCount;
    case "aboveMaximum":
    case "lineAboveMaximum":
      return problem.starterCount - problem.maximum;
    case "wrongStarterCount":
      return Math.abs(STARTER_COUNT - problem.starterCount);
    default:
      // The rest were thrown or set aside before any sub, and a sub never makes them.
      throw new Error(`A sub can't be weighed against ${problem.kind}`);
  }
}

/** A sweeper or libero short of a back three: standing for auto-subs, never set aside by a save. */
const NO_BACK_THREE: LineupProblem["kind"] = "noBackThree";

/** The kinds a lineup may stand with: a starter out of position, as a save sets aside, a classic
 *  starter with no line, who counts as not playing (`S05.71`), and a back three a sub left short. */
const STANDING_KINDS: readonly LineupProblem["kind"][] = [...OUT_OF_POSITION, "lineUnknown", NO_BACK_THREE];

/** A lineup that may stand, minus a starter outside his areas or on a role his positions no longer
 *  take: one who lost a position after he was placed stays in his slot, on his role, for the
 *  gameweek (spec/06), and lineup.ts reports it alone so a caller can set it aside. A sub is only
 *  ever put where he plays, on a role he takes. A sweeper or libero left with
 *  fewer than three centre-backs by a sub elsewhere keeps his role (roles.ts's roleIn): which roles
 *  a formation offers is the manager's pick, never a reason to refuse a sub. */
export function standingProblems(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode) {
  return lineupProblems(lineup, positions, rules).filter((problem) => !STANDING_KINDS.includes(problem.kind));
}
