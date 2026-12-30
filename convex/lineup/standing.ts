// Whether a lineup may stand for auto-subs (autoSubs.ts), and whether a sub leaves it any further
// from legal (spec/05, Auto-subs), and a classic league's line count out only because a starter
// moved line, which a save and the deadline set aside (spec/22 `S22.6`; #4442, #4496). Pure.

import { OUT_OF_POSITION, STARTER_COUNT, lineProblems, lineupProblems, type ClassicLineup, type Lineup, type LineupInForce, type LineupMode, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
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

/** In a classic league, the line the absentee left and what a sub for him is weighed against. A
 *  starter with no line counts on none, so the eleven already reads a man short on the line he left:
 *  read as on each line that is short, one of them his, a sub must fill it where the bench allows
 *  (`S22.11`, `S22.12`), and only a keeper fills GK's (`S05.5`). With no line short he left an
 *  outfield line above its minimum, and the eleven is weighed as it stands, as is one a rules change
 *  left outside the limits. */
export function linesHeLeft(absentee: Placement, before: LineupProblem[], mode: ClassicLineup): { line: Line | null; before: LineupProblem[] }[] {
  const line = mode.lines.get(absentee.playerCode) ?? null;
  const short = line === null ? before.filter((problem) => problem.kind === "lineBelowMinimum") : [];
  if (short.length === 0) return [{ line, before }];
  return short.map((gap) => ({
    line: gap.line,
    before: before.flatMap((problem) => (problem !== gap ? [problem] : gap.starterCount + 1 < gap.minimum ? [{ ...gap, starterCount: gap.starterCount + 1 }] : [])),
  }));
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

/** The starters whose line has changed since their lineup was set, whatever changed it (a run of
 *  starts, his first starts, the admin), when counting each on the line he was set on puts every
 *  line inside the limits: a count out only because they changed, which leaves them where they
 *  stand as a lost position does (spec/22 `S22.6`; spec/06, When positions change; #4496). A man
 *  coming on was set on no line, so he counts on his line today. Null when none changed or the
 *  limits are still missed. */
function movedOutOfLine(starters: readonly Placement[], mode: ClassicLineup): PlayerCode[] | null {
  const changed = starters.flatMap(({ playerCode, line }) => {
    const today = mode.lines.get(playerCode) ?? null;
    return line === undefined || today === null || today === line ? [] : [[playerCode, line] as const];
  });
  if (changed.length === 0) return null;
  const asSet = new Map([...mode.lines, ...changed]);
  return lineLimitProblems(starters, { ...mode, lines: asSet }).length === 0 ? changed.map(([playerCode]) => playerCode) : null;
}

/** The starters as a classic lineup is written: each keeps the line he was set on, else takes his
 *  line today, so a later change of line is known as one (`S22.6`). In any other league, as given. */
export function withLinesSet<Starter extends Placement>(starters: readonly Starter[], mode: LineupMode): Starter[] {
  if (!mode.classic) return [...starters];
  return starters.map((starter) => {
    const line = starter.line ?? mode.lines.get(starter.playerCode) ?? null;
    return line === null ? starter : { ...starter, line };
  });
}

/** The starters as a classic lineup is written after a slot is handed on or an Away mode swap: each
 *  keeps the line he was set on while the new eleven is inside every limit counted on those lines;
 *  if it isn't but is on today's, each takes his line today, so the eleven written stands on the
 *  lines it records and a later change of line is forgiven as one (`S22.6`; spec/06 `S06.7`; #4712).
 *  In any other league, as given. */
export function withLinesStoodOn<Starter extends Placement>(starters: readonly Starter[], mode: LineupMode): Starter[] {
  const set = withLinesSet(starters, mode);
  if (!mode.classic) return set;
  const asSet = new Map([...mode.lines, ...set.flatMap(({ playerCode, line }) => (line === undefined ? [] : [[playerCode, line] as const]))]);
  if (lineLimitProblems(set, { ...mode, lines: asSet }).length === 0 || lineLimitProblems(starters, mode).length > 0) return set;
  return withLinesSet(linesAsLeft(starters, []), mode);
}

/** `starters` with the line each `named` was set on in `before`, the lineup in force, where he
 *  starts in it; any line they came with dropped, as a manager's browser sends them. */
export function linesAsLeft<Starter extends Placement>(starters: readonly Starter[], before: readonly Placement[], named: (playerCode: PlayerCode) => boolean = () => true): Starter[] {
  return starters.map((starter) => {
    const { line: _sent, ...rest } = starter;
    const line = named(starter.playerCode) ? before.find(({ playerCode }) => playerCode === starter.playerCode)?.line : undefined;
    return (line === undefined ? rest : { ...rest, line }) as Starter;
  });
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
  // Each left in place is weighed on the line the lineup in force set him on (#4496).
  const moved = limits.length === 0 ? null : movedOutOfLine(linesAsLeft(starters, inForce.starters), mode);
  if (moved === null) return asIs;
  if (inForce.fromGameweek < gameweek && moved.some((playerCode) => inForce.keptOutOfPosition?.includes(playerCode))) return asIs;
  if (isWorse(limits, lineLimitProblems(inForce.starters, mode))) return asIs;
  return { problems: problems.filter((problem) => !limits.includes(problem)), kept: moved };
}
