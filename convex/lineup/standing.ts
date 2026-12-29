// Whether a lineup may stand for auto-subs (autoSubs.ts), and whether a sub leaves it any further
// from legal (spec/05, Auto-subs), and a classic league's line count out only because a starter
// moved line, which a save and the deadline set aside (spec/22 `S22.6`; #4442). Pure.

import { OUT_OF_POSITION, STARTER_COUNT, lineProblems, lineupProblems, type ClassicLineup, type Lineup, type LineupInForce, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import type { PlayerCode } from "../football/clubs/players";
import type { Line } from "../shared/lineNames";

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
  const problems = lineupProblems(lineup, positions, rules).filter((problem) => !STANDING_KINDS.includes(problem.kind));
  // A line count out only because a starter moved line never makes the eleven illegal (`S22.6`).
  if (rules.mode.classic && movedOutOfLine(lineup.starters, rules.mode) !== null) return problems.filter(({ kind }) => !LINE_LIMIT_KINDS.includes(kind));
  return problems;
}

/** A classic league's line limits missed. */
const LINE_LIMIT_KINDS: readonly LineupProblem["kind"][] = ["lineAboveMaximum", "lineBelowMinimum"];

const lineLimitProblems = (starters: readonly Placement[], mode: ClassicLineup): LineupProblem[] =>
  lineProblems(starters, mode).filter(({ kind }) => LINE_LIMIT_KINDS.includes(kind));

/** The starters a run of starts moved to another line, when counting each on the line he left puts
 *  every line inside the limits: a count out only because they moved, which leaves them where they
 *  stand as a lost position does (spec/22 `S22.6`; spec/06, When positions change). Null when none
 *  moved or the limits are still missed. */
function movedOutOfLine(starters: readonly Placement[], mode: ClassicLineup): PlayerCode[] | null {
  const movedFrom = mode.movedFrom ?? new Map<PlayerCode, Line>();
  const moved = starters.map(({ playerCode }) => playerCode).filter((playerCode) => movedFrom.has(playerCode));
  if (moved.length === 0) return null;
  const asBefore = new Map([...mode.lines, ...moved.map((playerCode) => [playerCode, movedFrom.get(playerCode)!] as const)]);
  return lineLimitProblems(starters, { ...mode, lines: asBefore }).length === 0 ? moved : null;
}

/** A save's problems with a line count out only because a starter moved line set aside, as
 *  lineup.ts's `withUnmovedSetAside` sets aside a lost position (`S22.6`, spec/06 `S06.7`): until
 *  the deadline after a save first keeps him, `kept` naming the moved starters for the row saved,
 *  and only while the save is no further out than the lineup in force is on today's lines. A limit
 *  the manager breaks himself is refused. */
export function withMovedLinesSetAside(
  problems: readonly LineupProblem[],
  starters: readonly Placement[],
  mode: RulesInMode["mode"],
  inForce: LineupInForce | null,
  gameweek: number,
): { problems: LineupProblem[]; kept: PlayerCode[] } {
  const asIs = { problems: [...problems], kept: [] };
  if (!mode.classic || inForce === null) return asIs;
  const limits = problems.filter(({ kind }) => LINE_LIMIT_KINDS.includes(kind));
  const moved = limits.length === 0 ? null : movedOutOfLine(starters, mode);
  if (moved === null) return asIs;
  if (inForce.fromGameweek < gameweek && moved.some((playerCode) => inForce.keptOutOfPosition?.includes(playerCode))) return asIs;
  if (isWorse(limits, lineLimitProblems(inForce.starters, mode))) return asIs;
  return { problems: problems.filter((problem) => !limits.includes(problem)), kept: moved };
}
