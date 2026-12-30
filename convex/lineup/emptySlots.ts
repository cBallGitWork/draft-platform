// An empty slot nobody can fill (spec/05 `S05.49`): it scores nothing, and never makes the lineup
// illegal or switches the auto team on. The save (lineups.ts), the auto team (autoTeam.ts) and the
// Tactics screen all judge a gap by this file, so the three never differ (#4114). Pure.

import { STARTER_COUNT, lineupProblems, type Lineup, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import { ALL_CELLS, playsCell, sameCell, withinShape, type Cell } from "./pitch";
import { inLawfulShape, type Preset } from "./presets";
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
 *  illegal. A bench man fills one when he plays an empty slot of one of `presets`, the league's in
 *  force, that the starters stand in where they are (in classic mode, which has none, when he has
 *  a line) and, put there, the lineup's counts still stand but for the slots left empty (#4793). */
export function saveProblems(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[]): LineupProblem[] {
  const problems = lineupProblems(lineup, positions, rules);
  const counts = countProblems(problems);
  const short = lineup.starters.length < STARTER_COUNT;
  if (!short || !onlyEmptySlots(counts) || gapFillable(lineup, positions, rules, presets)) return problems;
  return problems.filter(({ kind }) => !EMPTY_SLOT_KINDS.has(kind));
}

/** Whether a man on the bench can fill one of the lineup's empty slots (`fills`). */
export const gapFillable = (lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[]): boolean =>
  lineup.starters.length < STARTER_COUNT && lineup.bench.some((playerCode) => fills(playerCode, lineup, positions, rules, presets));

/** Of `before`, the starters of the row in force, each the lineup saved no longer `named` (gone from
 *  the squad), in the slot he left, where the lineup's `cells` leave that slot empty: saved on the
 *  row, the slot stays in the lineup's shape, so the Tactics tab, the auto team, auto-subs and
 *  scoring all still read it, and a man who fits it fills it at the deadline (`S05.49`; spec/05,
 *  Auto-subs; #4203). None where they'd field more than eleven or, outside a classic league, stand
 *  the side in no lawful shape. */
export function gapsKept<Starter extends Placement & Cell>(
  cells: readonly Cell[],
  named: readonly PlayerCode[],
  before: readonly Starter[],
  { presets, classic }: { presets: readonly Preset[]; classic: boolean },
): Starter[] {
  const gone = before.filter((left) => !named.includes(left.playerCode) && !cells.some((cell) => sameCell(cell, left)));
  if (gone.length === 0 || cells.length + gone.length > STARTER_COUNT) return [];
  return classic || inLawfulShape([...cells, ...gone], presets, before) ? gone : [];
}

/** Whether the bench man, started in a free cell he plays that leaves the starters in one of
 *  `presets`, leaves only empty slots against the lineup's counts. Classic mode reads his line,
 *  never a cell. */
function fills(playerCode: PlayerCode, lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[]): boolean {
  const free = ALL_CELLS.filter((cell) => !lineup.starters.some((starter) => sameCell(starter, cell)));
  const { mode } = rules;
  const inAPreset = (cell: Cell) => presets.some((preset) => withinShape([...lineup.starters, cell], preset.cells));
  const cells = mode.classic
    ? (mode.lines.get(playerCode) ?? null) === null ? [] : free.slice(0, 1)
    : free.filter((cell) => playsCell(positions.get(playerCode) ?? [], cell) && inAPreset(cell));
  const bench = lineup.bench.filter((code) => code !== playerCode);
  return cells.some((cell) => onlyEmptySlots(countProblems(lineupProblems({ starters: [...lineup.starters, { playerCode, ...cell }], bench }, positions, rules))));
}
