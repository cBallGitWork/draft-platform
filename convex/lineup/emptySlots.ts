// An empty slot nobody can fill (spec/05 `S05.49`): it scores nothing, and never makes the lineup
// illegal or switches the auto team on. The save (lineups.ts), the auto team (autoTeam.ts) and the
// Tactics screen all judge a gap by this file, so the three never differ (#4114). Pure.

import { STARTER_COUNT, lineupProblems, type Lineup, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import { ALL_CELLS, cellOf, heldCell, mayStand, playsCell, sameCell, withinShape, type Cell } from "./pitch";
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
 *  a line) and, put there, the lineup's counts still stand but for the slots left empty (#4793).
 *  Where `gaps` names every empty slot, as the Tactics tab sent them or the row holds them, only
 *  those decide, never a slot of another formation the starters stand in (`S05.94`; #5050). */
export function saveProblems(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[], gaps: readonly Cell[] = []): LineupProblem[] {
  const problems = lineupProblems(lineup, positions, rules);
  const counts = countProblems(problems);
  const short = lineup.starters.length < STARTER_COUNT;
  if (!short || !onlyEmptySlots(counts) || gapFillable(lineup, positions, rules, presets, gaps)) return problems;
  return problems.filter(({ kind }) => !EMPTY_SLOT_KINDS.has(kind));
}

/** Whether a man on the bench can fill one of the lineup's empty slots (`fills`): only those `gaps`
 *  names, where it names them all (`slotsKnown`). */
export function gapFillable(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[], gaps: readonly Cell[] = []): boolean {
  const known = slotsKnown(lineup, gaps);
  return lineup.starters.length < STARTER_COUNT && lineup.bench.some((playerCode) => fills(playerCode, lineup, positions, rules, presets, known));
}

/** Of `gaps`, the lineup's empty slots, each no man on the bench can fill (`fills`), not even out of
 *  position (`mayStand`), judged one slot at a time: what Tactics names as a slot nobody can play
 *  (spec/05 `S05.99`, `S05.108`). */
export function gapsNobodyFills(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[], gaps: readonly Cell[]): Cell[] {
  return gaps.filter((gap) => !lineup.bench.some((playerCode) => fills(playerCode, lineup, positions, rules, presets, [gap], mayStand)));
}

/** Of `gaps`, the cells no starter holds, where they are as many as the lineup is short of eleven;
 *  else null, the empty slots unknown, so a slot of any preset the starters stand in may be one. */
function slotsKnown(lineup: Lineup, gaps: readonly Cell[]): Cell[] | null {
  const open = gaps.filter((gap, index) => !lineup.starters.some((starter) => sameCell(starter, gap)) && gaps.findIndex((each) => sameCell(each, gap)) === index);
  return open.length > 0 && open.length === STARTER_COUNT - lineup.starters.length ? open : null;
}

/** In a classic league, the men who go into `lineup`'s empty slots at the deadline, though their
 *  manager never opened Tactics (spec/22 `S22.30`): the first on the bench, in bench order, whose
 *  line fits one (`fills`), then again while a slot is left and a man fits, each in a free cell.
 *  `lineup` holds every slot kept for a man gone among its starters, so none is filled twice. None
 *  outside a classic league. */
export function classicGapsFilled(lineup: Lineup, positions: PlayerPositions, rules: RulesInMode): Placement[] {
  if (!rules.mode.classic) return [];
  const added: Placement[] = [];
  let current = lineup;
  while (current.starters.length < STARTER_COUNT) {
    const playerCode = current.bench.find((code) => fills(code, current, positions, rules, [], null));
    const cell = ALL_CELLS.find((each) => !current.starters.some((starter) => sameCell(starter, each)));
    if (playerCode === undefined || cell === undefined) break;
    const starter = { playerCode, area: cell.area, lane: cell.lane };
    added.push(starter);
    current = { starters: [...current.starters, starter], bench: current.bench.filter((code) => code !== playerCode) };
  }
  return added;
}

/** Of `before`, the starters of the row in force, each the lineup saved no longer `named` (gone from
 *  the squad), in the slot he left, where the lineup's `cells` leave that slot empty: saved on the
 *  row, the slot stays in the lineup's shape, so the Tactics tab, the auto team, auto-subs and
 *  scoring all still read it, and a man who fits it fills it at the deadline (`S05.49`; spec/05,
 *  Auto-subs; #4203). None where they'd field more than eleven or, outside a classic league, stand
 *  the side in no lawful shape. */
function gapsKept<Starter extends Placement & Cell>(
  cells: readonly Cell[],
  named: readonly PlayerCode[],
  before: readonly Starter[],
  { presets, classic }: { presets: readonly Preset[]; classic: boolean },
): Starter[] {
  const gone = before.filter((left) => !named.includes(left.playerCode) && !cells.some((cell) => sameCell(cell, left)));
  if (gone.length === 0 || cells.length + gone.length > STARTER_COUNT) return [];
  return classic || inLawfulShape([...cells, ...gone], presets, before) ? gone : [];
}

/** The code a slot is held under on the row when its manager saved it empty though no man had stood
 *  there, nobody left fitting it: a starter no player is. Held so, it stays in the lineup's shape as
 *  a slot left by a man who has gone does (`gapsKept`), and the Tactics tab, the auto team,
 *  auto-subs and scoring read it as one, so a man who fits it fills it at the deadline (`S05.94`;
 *  #4835). Sportmonks' ids are all above nought. */
const emptySlotCode = (index: number): PlayerCode => -(index + 1);

/** Whether the row's starter is a slot saved empty (`emptySlotCode`), no player. */
export const isEmptySlot = ({ playerCode }: Pick<Placement, "playerCode">): boolean => playerCode < 0;

/** The empty slots a save names: those the Tactics tab sent `empty`, where all are on the pitch,
 *  and those the row in force holds saved empty. `saveProblems` judges a gap by them where they are
 *  all the lineup's (`S05.94`; #5050). */
export const emptySlotsNamed = (empty: readonly { area: string; lane: string }[] = [], row: readonly Placement[] = []): Cell[] => [
  ...(cellsOnPitch(empty) ?? []),
  ...row.filter(isEmptySlot).map(heldCell),
];

/** The empty slots a save keeps on the row: `gapsKept`'s, for men gone, then, each under its
 *  `emptySlotCode`, `emptySlotsKept`'s, for those the Tactics tab sent `empty`, and any other its
 *  shape still leaves open (`openSlotsOf`), such as one empty since the first lineup, which nothing
 *  on the row tells the tab of. A slot saved empty before is no man gone: it is kept again as one
 *  of these while it stays empty. `lawful` is whether cells stand in a shape the save may take. */
export function gapsSaved<Starter extends Placement & Cell>(
  cells: readonly Cell[],
  named: readonly PlayerCode[],
  before: readonly Starter[],
  empty: readonly Cell[],
  shapes: { presets: readonly Preset[]; classic: boolean; lawful: (cells: readonly Cell[]) => boolean },
): (Placement & Cell)[] {
  const gone = gapsKept(cells, named, before.filter((starter) => !isEmptySlot(starter)), shapes);
  const sent = emptySlotsKept(empty, cells, gone, shapes);
  const open = shapes.classic ? [] : openSlotsOf([...cells, ...gone, ...sent], shapes.presets.map((preset) => preset.cells));
  return [...gone, ...heldEmpty([...sent, ...open])];
}

/** `cells` as the row holds slots saved empty, each under its `emptySlotCode`. */
const heldEmpty = (cells: readonly Cell[]): (Placement & Cell)[] => cells.map((cell, index) => ({ playerCode: emptySlotCode(index), ...cell }));

/** The empty slots of a saved row as a draft pick, or one undone, leaves its `starters`
 *  (draftPickLineup.ts; `S05.94`): those they leave open in the row's own shape, or, once a pick has
 *  moved them out of it, in the first of `shapes` they stand in. A classic league's have no shape
 *  (spec/22), so only the slots the row already held empty stay, those the pick didn't take. */
export function emptySlotsAfterPick(
  row: readonly Placement[],
  starters: readonly Placement[],
  shapes: readonly (readonly Cell[])[],
  classic: boolean,
): (Placement & Cell)[] {
  const stays = row.filter((starter) => !classic || isEmptySlot(starter) || starters.some(({ playerCode }) => playerCode === starter.playerCode));
  return heldEmpty(openSlotsOf(starters.map(heldCell), [stays.map(heldCell), ...(classic ? [] : shapes)]));
}

/** The slots `held` leaves open in the first of `shapes`, in order, that it stands in: none for a
 *  full eleven, or a side in none of them. */
function openSlotsOf(held: readonly Cell[], shapes: readonly (readonly Cell[])[]): Cell[] {
  const shape = shapes.find((cells) => withinShape(held, cells)) ?? [];
  return shape.filter((cell) => !held.some((each) => sameCell(each, cell))).map(({ area, lane }) => ({ area, lane }));
}

/** The slots the Tactics tab sent `empty`, as cells; null where one isn't on the pitch, so the save
 *  refuses a side standing in no formation rather than throwing (#4835). */
export function cellsOnPitch(empty: readonly { area: string; lane: string }[]): Cell[] | null {
  const cells = empty.map(cellOf);
  return cells.every((cell) => cell !== null) ? cells : null;
}

/** Of `empty`, the slots the Tactics tab saved with nobody in, those neither the starters' `cells`
 *  nor the `gaps` kept for men gone hold. None where they'd field more than eleven or, outside a
 *  classic league, stand the side in no lawful shape. The save has already refused a gap a bench
 *  man could fill (`saveProblems`). */
function emptySlotsKept(
  empty: readonly Cell[],
  cells: readonly Cell[],
  gaps: readonly Cell[],
  { lawful, classic }: { lawful: (cells: readonly Cell[]) => boolean; classic: boolean },
): Cell[] {
  const held = [...cells, ...gaps];
  const kept = empty.filter((cell, index, all) => !held.some((each) => sameCell(each, cell)) && all.findIndex((each) => sameCell(each, cell)) === index);
  if (kept.length === 0 || held.length + kept.length > STARTER_COUNT) return [];
  return classic || lawful([...held, ...kept]) ? kept : [];
}

/** Whether the bench man, started in a free cell he plays (or by `plays` may stand in) that leaves the starters in one of
 *  `presets`, or in one of the `known` empty slots where they are known, leaves only empty slots
 *  against the lineup's counts. Classic mode reads his line, never a cell. */
function fills(playerCode: PlayerCode, lineup: Lineup, positions: PlayerPositions, rules: RulesInMode, presets: readonly Preset[], known: readonly Cell[] | null, plays = playsCell): boolean {
  const free = ALL_CELLS.filter((cell) => !lineup.starters.some((starter) => sameCell(starter, cell)));
  const { mode } = rules;
  const inAPreset = (cell: Cell) =>
    known === null ? presets.some((preset) => withinShape([...lineup.starters, cell], preset.cells)) : known.some((gap) => sameCell(gap, cell));
  const cells = mode.classic
    ? (mode.lines.get(playerCode) ?? null) === null ? [] : free.slice(0, 1)
    : free.filter((cell) => plays(positions.get(playerCode) ?? [], cell) && inAPreset(cell));
  const bench = lineup.bench.filter((code) => code !== playerCode);
  return cells.some((cell) => onlyEmptySlots(countProblems(lineupProblems({ starters: [...lineup.starters, { playerCode, ...cell }], bench }, positions, rules))));
}
