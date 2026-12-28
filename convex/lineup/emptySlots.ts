// An empty slot nobody can fill (spec/05 `S05.49`): it scores nothing, and never makes the lineup
// illegal or switches the auto team on. The save (lineups.ts), the auto team (autoTeam.ts) and the
// Tactics screen all judge a gap by this file, so the three never differ (#4114). Pure.

import { STARTER_COUNT, lineupProblems, type Lineup, type LineupProblem, type PlayerPositions, type RulesInMode } from "./lineup";
import { ALL_CELLS, playsCell, sameCell } from "./pitch";
import type { PlayerCode } from "../football/clubs/players";

/** Whether empty slots are all `problems` holds: fewer than eleven, and no more men short of the
 *  minimums than there are empty slots. True of none. */
export function onlyEmptySlots(problems: readonly LineupProblem[]): boolean {
  let empty = 0;
  let short = 0;
  for (const problem of problems) {
    if (problem.kind === "wrongStarterCount") empty = STARTER_COUNT - problem.starterCount;
    else if (problem.kind === "belowMinimum" || problem.kind === "lineBelowMinimum") short += problem.minimum - problem.starterCount;
    else return false;
  }
  return short <= empty;
}

/** The problems a lineup's count of men gives it: how many start, and how many in each area or line. */
const COUNT_KINDS: ReadonlySet<LineupProblem["kind"]> = new Set(["wrongStarterCount", "belowMinimum", "aboveMaximum", "lineBelowMinimum", "lineAboveMaximum"]);
const countProblems = (problems: readonly LineupProblem[]) => problems.filter(({ kind }) => COUNT_KINDS.has(kind));
/** What empty slots alone give a lineup: too few men, and an area or line short for them. */
const EMPTY_SLOT_KINDS: ReadonlySet<LineupProblem["kind"]> = new Set(["wrongStarterCount", "belowMinimum", "lineBelowMinimum"]);

/** Every reason a manager can't save the lineup (lineup.ts's `lineupProblems`), less its empty
 *  slots when nobody on the bench can fill one: such a slot stays empty and never makes the lineup
 *  illegal. A bench man fills one when he plays a free cell (in classic mode, has a line) and, put
 *  there, the lineup's counts still stand but for the slots left empty. */
export function saveProblems(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode): LineupProblem[] {
  const problems = lineupProblems(lineup, positions, rules);
  const counts = countProblems(problems);
  const short = lineup.starters.length < STARTER_COUNT;
  if (!short || !onlyEmptySlots(counts) || lineup.bench.some((playerCode) => fills(playerCode, lineup, positions, rules))) return problems;
  return problems.filter(({ kind }) => !EMPTY_SLOT_KINDS.has(kind));
}

/** Whether the bench man, started in a free cell he plays, leaves only empty slots against the
 *  lineup's counts. Classic mode reads his line, never a cell. */
function fills(playerCode: PlayerCode, lineup: Lineup, positions: PlayerPositions, rules: RulesInMode): boolean {
  const free = ALL_CELLS.filter((cell) => !lineup.starters.some((starter) => sameCell(starter, cell)));
  const { mode } = rules;
  const cells = mode.classic
    ? (mode.lines.get(playerCode) ?? null) === null ? [] : free.slice(0, 1)
    : free.filter((cell) => playsCell(positions.get(playerCode) ?? [], cell));
  const bench = lineup.bench.filter((code) => code !== playerCode);
  return cells.some((cell) => onlyEmptySlots(countProblems(lineupProblems({ starters: [...lineup.starters, { playerCode, ...cell }], bench }, positions, rules))));
}
