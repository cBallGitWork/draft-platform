// The lineup a team holds before its manager saves one (spec/05, The pitch; #637, #836): "you
// don't save to create, you save to edit", and the slot a draft pick takes in one saved mid-draft
// (#4401). Pure functions; lineups.ts and draftPickLineup.ts store what they pick.

import { FIRST_PRESETS, type Preset } from "./presets";
import { ALL_CELLS, byPitchOrder, cellKey, LINE_OF_AREA, mayStand, playsCell, playsOwnPosition, sameCell, withinShape, type Cell } from "./pitch";
import type { Position } from "../positions/positionTables";
import { lineupProblems, STARTER_COUNT, type ClassicLineup, type PlayerPositions, type RulesInMode } from "./lineup";
import { LINE_NAMES, type Line } from "../shared/lineNames";
import { isRole, offersRole } from "./roles";
import { droppedStarter } from "../shared/bestRole";
import type { RoleStars } from "../shared/starsShape";
import { matched, mostValuePairs } from "../shared/matching";

/** The formation spec/05 gives every first lineup, whatever presets the league has. */
const FIRST_FORMATION = "4-4-2";

const FIRST_CELLS = FIRST_PRESETS.find((preset) => preset.name === FIRST_FORMATION)!.cells;

/** A starter as a stored row holds him: his cell, and the role he was given, none meaning the
 *  slot's first. */
type FirstStarter = Cell & { playerCode: number; role?: string };

/** A lineup.ts Lineup whose every cell is on the pitch, as a stored row holds it. */
export interface FirstLineup {
  starters: FirstStarter[];
  bench: number[];
}

/** The league's rules a first lineup reads, in force in its gameweek: its presets, in order,
 *  each area's limits on the pitch, and its game mode. */
export interface FirstLineupRules extends RulesInMode {
  presets: readonly Preset[];
}

/** The squad's first lineup, in the order it was picked (spec/05, The pitch). Each pick goes into
 *  the deepest open 4-4-2 slot of his own position, else the deepest he can play (`S05.89`), so a
 *  later pick never moves an earlier one; with none open, or no positions yet, or kept there (`keptOnBench`), he goes on the bench in pick order.
 *  If that leaves a slot empty, or the league's limits refuse it, it is the first of the league's
 *  presets the squad fills completely within them instead; in classic mode, which has no presets,
 *  the most men filled in pick order within the line limits (spec/22 `S22.8`), every empty slot
 *  one the short lines need. If none does, it is the first preset the squad fills with men out of
 *  position in the slots it can't fill naturally (`filledOutOfPosition`). If none does that either, the 4-4-2 stands as it is: an empty slot scores
 *  nothing. `rules` is null for a league with no rules yet, which has only the
 *  4-4-2. In classic mode each eleven is judged on its lines, and a player with none stays on the
 *  bench (spec/22 `S22.21`). Until the draft is built, the order players joined the squad stands in
 *  for the order they were picked. */
export function firstLineup(
  pickOrder: readonly number[],
  positions: PlayerPositions,
  rules: FirstLineupRules | null,
  keptOnBench: ReadonlySet<number> = new Set(),
): FirstLineup {
  const mode = rules?.mode;
  const benched = mode?.classic ? new Set([...keptOnBench, ...pickOrder.filter((playerCode) => (mode.lines.get(playerCode) ?? null) === null)]) : keptOnBench;
  const fourFourTwo = placedInPickOrder(FIRST_CELLS, pickOrder, positions, benched, () => true);
  if (rules === null) return fourFourTwo;
  // A slot empty is a problem too, short of eleven. A role isn't: each is given after, one he may
  // take (`withDroppedRoles`), so a number ten up front stands.
  const stands = (lineup: FirstLineup) => lineupProblems(lineup, positions, rules).every(({ kind }) => kind === "roleNotHis");
  if (stands(fourFourTwo)) return fourFourTwo;
  for (const { cells } of rules.presets) {
    const filled = filledInPickOrder(cells, pickOrder, positions, benched);
    if (filled !== null && stands(filled)) return filled;
  }
  // Classic has no formations to hold men to (`S22.8`): short of eleven, it starts the most the
  // line limits allow, never the 4-4-2 by real positions, which no limit checks (#4795).
  if (mode?.classic) return filledInLines(pickOrder, positions, mode, benched);
  for (const { cells } of rules.presets) {
    const filled = filledOutOfPosition(cells, pickOrder, positions, benched);
    if (filled !== null && stands(filled)) return filled;
  }
  return fourFourTwo;
}

/** Each starter on the role he was dropped in on (spec/05 Roles; Craig, 1 Nov 2026: each pick going
 *  onto the pitch is a drop): one still in the cell `held` has him in keeps the role he had there;
 *  anyone placed anew, or whose role the new shape no longer offers (a sweeper with two centre-backs
 *  left), starts on his best-star role (shared/bestRole.ts). */
export function withDroppedRoles(
  picked: FirstLineup,
  ratingsOf: (playerCode: number) => readonly RoleStars[],
  positions: PlayerPositions,
  held: readonly FirstStarter[] = [],
): FirstLineup {
  const formation = picked.starters;
  const starters = picked.starters.map((starter) => {
    const before = held.find((each) => each.playerCode === starter.playerCode && sameCell(each, starter));
    if (before !== undefined && (before.role === undefined || offersRole(before, before.role, formation) || !isRole(before.role))) return before;
    return droppedStarter(starter.playerCode, starter, formation, ratingsOf(starter.playerCode), positions.get(starter.playerCode) ?? []);
  });
  return { starters, bench: picked.bench };
}

/** Who stays on the bench when the first lineup is picked again: each benched player who, with his
 *  positions now, could have taken a slot of `held` when he was picked, one empty or held by a
 *  later pick. Only having no positions then put him there, and spec/05 keeps him there until his
 *  manager moves him. A slot held by someone who has since left the squad doesn't count: who was
 *  picked first can't be told, so a benched player may step into it. */
export function keptOnBenchOf(held: FirstLineup, pickOrder: readonly number[], positions: PlayerPositions): Set<number> {
  const shapeCells = held.starters.length < FIRST_CELLS.length ? FIRST_CELLS : held.starters;
  const holderOf = new Map(held.starters.map((starter) => [cellKey(starter), starter.playerCode]));
  const pickedAt = (playerCode: number) => pickOrder.indexOf(playerCode);
  return new Set(
    held.bench.filter((playerCode) => {
      if (pickedAt(playerCode) === -1) return false;
      const playerPositions = positions.get(playerCode) ?? [];
      return shapeCells.some((cell) => {
        if (!playsCell(playerPositions, cell)) return false;
        const holder = holderOf.get(cellKey(cell));
        return holder === undefined || pickedAt(holder) > pickedAt(playerCode);
      });
    }),
  );
}

/** The slot a draft pick takes in a lineup its manager has saved (spec/05 `S05.49`; #4401, #4495):
 *  in the first of `shapes`, in order, that the `starters` still stand in and that has a slot open
 *  he plays, the deepest of his own position there, else the deepest he plays (`S05.89`), so
 *  nobody the manager placed moves and one striker never locks the team into the one shape with a
 *  wide striker's slot; null for none, when he goes on the bench. */
export function openSlotFor(positions: readonly Position[], starters: readonly Cell[], shapes: readonly (readonly Cell[])[]): Cell | null {
  for (const shape of shapes) {
    if (!withinShape(starters, shape)) continue;
    const open = ALL_CELLS.filter((cell) => !starters.some((starter) => sameCell(starter, cell)) && shape.some((each) => sameCell(each, cell)));
    const cell = open.find((each) => playsOwnPosition(positions, each)) ?? open.find((each) => playsCell(positions, each));
    if (cell !== undefined) return cell;
  }
  return null;
}

/** The picks placed in turn, each into the deepest open cell that still lets the later picks fill
 *  every cell, so the shape is filled whenever the squad can fill it; null when it can't. */
function filledInPickOrder(
  cells: readonly Cell[],
  pickOrder: readonly number[],
  positions: PlayerPositions,
  keptOnBench: ReadonlySet<number>,
): FirstLineup | null {
  const playable = pickOrder.filter((playerCode) => !keptOnBench.has(playerCode));
  if (!canFill(cells, playable, positions)) return null;
  const stillFillable = (open: readonly Cell[], laterPicks: readonly number[]) =>
    canFill(open, laterPicks.filter((playerCode) => playable.includes(playerCode)), positions);
  return placedInPickOrder(cells, pickOrder, positions, keptOnBench, stillFillable);
}

/** The shape filled by as many men who play their slots as can be, the rest out of position in slots
 *  that would otherwise stand empty (spec/05 `S05.49`, `S05.103`); of those ways, the one starting
 *  the earliest picks, then the most in their own position. Null when the squad can't fill it even so. */
function filledOutOfPosition(cells: readonly Cell[], pickOrder: readonly number[], positions: PlayerPositions, keptOnBench: ReadonlySet<number>): FirstLineup | null {
  // Each step outweighs all below it over a whole eleven.
  const ownWorth = 1;
  const pickWorth = ownWorth * (cells.length + 1);
  const playsWorth = pickWorth * pickOrder.length * (cells.length + 1);
  const filledWorth = playsWorth * (cells.length + 1);
  const worth = (playerCode: number, cell: Cell): number | null => {
    const his = positions.get(playerCode) ?? [];
    if (keptOnBench.has(playerCode) || !mayStand(his, cell)) return null;
    const picked = pickOrder.length - pickOrder.indexOf(playerCode);
    return filledWorth + (playsCell(his, cell) ? playsWorth : 0) + picked * pickWorth + (playsOwnPosition(his, cell) ? ownWorth : 0);
  };
  const { pairs } = mostValuePairs(pickOrder, cells.toSorted(byPitchOrder), worth);
  if (pairs.length < cells.length) return null;
  const starters = pairs.map(([playerCode, { area, lane }]) => ({ playerCode, area, lane }));
  return { starters: starters.toSorted(byPitchOrder), bench: pickOrder.filter((playerCode) => !starters.some((starter) => starter.playerCode === playerCode)) };
}

/** A classic squad's eleven in pick order (spec/22 `S22.8`): each pick starts while the picks after
 *  him can still make it up inside every line's limits, the rest on the bench in pick order. A
 *  squad that can't field eleven starts as many as it can with no line over its maximum and no
 *  more men short of the minimums than slots left empty, so only empty slots stand against it
 *  (emptySlots.ts, `S05.49`; #4795). Only a starter's line counts in classic mode, so each takes
 *  the deepest free cell of his line he plays, else the first of his line, else any. */
function filledInLines(
  pickOrder: readonly number[],
  positions: PlayerPositions,
  { lines, lineLimits }: ClassicLineup,
  keptOnBench: ReadonlySet<number>,
): FirstLineup {
  const lineOfPick = (playerCode: number) => (keptOnBench.has(playerCode) ? null : (lines.get(playerCode) ?? null));
  const counts = new Map<Line, number>();
  // Whether the later picks can take the side to `fielded` men with no line over its maximum and
  // no more men short of the minimums than the slots left empty. A man added to a line short of
  // its minimum cuts the shortfall as he takes a slot, so those are counted first.
  const fits = (fielded: number, laterPicks: readonly number[]) => {
    const left = fielded - [...counts.values()].reduce((sum, count) => sum + count, 0);
    let most = 0;
    let short = 0;
    let shortFilled = 0;
    for (const line of LINE_NAMES) {
      const mostMore = Math.min(lineLimits[line].maximum - (counts.get(line) ?? 0), laterPicks.filter((playerCode) => lineOfPick(playerCode) === line).length);
      if (mostMore < 0) return false;
      const lineShort = shortOfMinimum(line, counts, lineLimits);
      short += lineShort;
      shortFilled += Math.min(lineShort, mostMore);
      most += mostMore;
    }
    return left >= 0 && left <= most && short - Math.min(left, shortFilled) <= STARTER_COUNT - fielded;
  };
  let fielded = STARTER_COUNT;
  while (fielded > 0 && !fits(fielded, pickOrder)) fielded--;
  const starting: { playerCode: number; line: Line }[] = [];
  const bench: number[] = [];
  pickOrder.forEach((playerCode, index) => {
    const line = lineOfPick(playerCode);
    if (line !== null) {
      counts.set(line, (counts.get(line) ?? 0) + 1);
      if (fits(fielded, pickOrder.slice(index + 1))) {
        starting.push({ playerCode, line });
        return;
      }
      counts.set(line, counts.get(line)! - 1);
    }
    bench.push(playerCode);
  });
  let free = [...ALL_CELLS];
  const starters = starting.map(({ playerCode, line }) => {
    const ofLine = free.filter((cell) => LINE_OF_AREA[cell.area] === line);
    const cell = ofLine.find((each) => playsCell(positions.get(playerCode) ?? [], each)) ?? ofLine[0] ?? free[0];
    free = free.filter((other) => other !== cell);
    return { playerCode, area: cell.area, lane: cell.lane };
  });
  return { starters: starters.toSorted(byPitchOrder), bench };
}

/** How many more men `line` needs to reach its minimum, with `counts` starting in each line. */
const shortOfMinimum = (line: Line, counts: ReadonlyMap<Line, number>, lineLimits: ClassicLineup["lineLimits"]) =>
  Math.max(0, lineLimits[line].minimum - (counts.get(line) ?? 0));

/** Whether the men every line still needs to reach its minimum (spec/22 `S22.9`), with `counts`
 *  starting in each, fit in the `placesLeft` of the eleven: what `filledInLines` asks of a full
 *  eleven, and a classic pick after a mid-draft save is held to, when the later picks aren't known (#4585). */
export function leavesRoomForMinimums(counts: ReadonlyMap<Line, number>, placesLeft: number, lineLimits: ClassicLineup["lineLimits"]): boolean {
  return LINE_NAMES.reduce((sum, line) => sum + shortOfMinimum(line, counts, lineLimits), 0) <= placesLeft;
}

/** Each pick in turn into the deepest open cell of his own position, else the deepest he plays
 *  (spec/05 `S05.89`), back to front then left to right, that `allows` given the cells still open after it and the picks after him; the rest on the bench in
 *  pick order. Starters are listed in the pitch's order. */
function placedInPickOrder(
  cells: readonly Cell[],
  pickOrder: readonly number[],
  positions: PlayerPositions,
  keptOnBench: ReadonlySet<number>,
  allows: (openAfter: readonly Cell[], laterPicks: readonly number[]) => boolean,
): FirstLineup {
  let open = cells.toSorted(byPitchOrder);
  const starters: FirstLineup["starters"] = [];
  const bench: number[] = [];
  pickOrder.forEach((playerCode, index) => {
    const playerPositions = keptOnBench.has(playerCode) ? [] : (positions.get(playerCode) ?? []);
    const laterPicks = pickOrder.slice(index + 1);
    const openTo = (plays: typeof playsCell) =>
      open.find((candidate) => plays(playerPositions, candidate) && allows(open.filter((other) => other !== candidate), laterPicks));
    const cell = openTo(playsOwnPosition) ?? openTo(playsCell);
    if (cell === undefined) {
      bench.push(playerCode);
      return;
    }
    open = open.filter((other) => other !== cell);
    starters.push({ playerCode, area: cell.area, lane: cell.lane });
  });
  return { starters: starters.toSorted(byPitchOrder), bench };
}

/** Whether these players can fill every one of these cells, one player a cell, each in a cell he
 *  plays (shared/matching.ts). */
function canFill(cells: readonly Cell[], players: readonly number[], positions: PlayerPositions): boolean {
  if (cells.length > players.length) return false;
  const playersFor = (cellIndex: number) => players.filter((playerCode) => playsCell(positions.get(playerCode) ?? [], cells[cellIndex]));
  return matched(cells.map((_, cellIndex) => cellIndex), playersFor, (playerCode) => playerCode).size === cells.length;
}
