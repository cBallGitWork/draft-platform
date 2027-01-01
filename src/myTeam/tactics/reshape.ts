// The lineup reshaped to a preset's cells (spec/05; Craig, 26 Oct, 1 Nov and 10 Nov 2026; #1025):
// own area first, and best fit where that leaves a starter out or a slot empty, out of position
// before anyone is benched and the weakest going if someone must (`S05.102`). Pure; a preset,
// a classic formation and a saved plan all reshape the pitch through it.

import { AREAS, byPitchOrder, isOutOfPosition, LANES, mayStand, playsCell, playsOwnPosition, sameCell, type Cell } from "../../../convex/lineup/pitch";
import { offersRole, roleIn, rolesOfSlot, takesRoleAt } from "../../../convex/lineup/roles";
import { droppedInto, onStandingCells, starts, startersInOrder, type EditedLineup, type ReshapeRules, type PositionsOf, type RatingsOf, type Starter } from "./lineupEdits";
import { mostValuePairs } from "../../../convex/shared/matching";

/** The lineup reshaped to a preset's cells (spec/05; Craig, 26 Oct and 1 Nov 2026): each starter,
 *  back to front, moves to a free cell of the shape he plays in his own area: the one he stands in,
 *  else one of his own position (`S05.89`), else the nearest lane to his own. Anyone the shape has no room for there then takes the free cell he plays in the
 *  nearest area, the deeper on a tie; anyone left over goes to the front of the bench, in that
 *  order. Then each bench player, in bench order, takes the first free cell he plays, back to
 *  front (Craig, 1 Nov 2026; #1025), one who is out only where no fit one can (`S05.90`); cells still empty are the shape's slots to fill. Only when
 *  that leaves a starter out or a slot empty, or brings on a man who is out, does it place everyone by
 *  best fit instead (`bestFit`; Craig, 10 Nov 2026, on #1025), taken where it starts other men. One whose new slot doesn't offer his role starts on his best-star role there (Craig,
 *  1 Nov 2026), unless his slot offers again the role remembered for him (`remembered`, `S05.85`).
 *  A cell nobody fits stays in the shape, empty (`vacated`), as the server keeps it (`S05.49`). */
export function reshaped(draft: EditedLineup, cells: readonly Cell[], rules: ReshapeRules, ratingsOf: RatingsOf, remembered: RememberedRoles = new Map()): EditedLineup {
  const shaped = placedOn(draft, cells, rules, ratingsOf);
  const starters = onStandingCells(shaped.starters, ratingsOf, rules.positionsOf);
  const vacated = cells.filter((cell) => !starters.some((starter) => sameCell(starter, cell))).map(({ area, lane }) => ({ area, lane }));
  return { ...shaped, starters: starters.map((starter) => givenBack(starter, starters, remembered, rules.positionsOf)), ...(vacated.length > 0 && { vacated }) };
}

/** The role a manager last picked for each man while Tactics is open, by player (spec/05 `S05.85`). */
export type RememberedRoles = ReadonlyMap<number, string>;

/** A starter given back the role remembered for him where his slot offers it again and he may take
 *  it (`S05.85`), the slot's first given as none, as `movedInto` gives it. */
function givenBack(starter: Starter, cells: readonly Cell[], remembered: RememberedRoles, positionsOf: PositionsOf): Starter {
  const role = remembered.get(starter.playerCode);
  if (role === undefined || !offersRole(starter, role, cells) || !takesRoleAt(positionsOf(starter.playerCode), starter, role)) return starter;
  const { playerCode, area, lane } = starter;
  return { playerCode, area, lane, ...(role !== rolesOfSlot(starter, cells)[0].key && { role }) };
}

const nobody = () => false;

/** Everyone placed on the preset's cells, each on the role `movedInto` or `droppedInto` gives him. */
function placedOn(draft: EditedLineup, cells: readonly Cell[], rules: ReshapeRules, ratingsOf: RatingsOf): EditedLineup {
  const { isOut = nobody } = rules;
  const first = ownAreaFirst(draft, cells, rules, ratingsOf);
  const kept = (shaped: EditedLineup) => draft.starters.filter(({ playerCode }) => starts(shaped, playerCode)).length;
  const bringsOnOut = first.starters.some(({ playerCode }) => isOut(playerCode) && !starts(draft, playerCode));
  if (first.starters.length === cells.length && kept(first) === draft.starters.length && !bringsOnOut) return first;
  const fit = bestFit(draft, cells, rules, ratingsOf);
  const sameMen = fit.starters.length === first.starters.length && fit.starters.every(({ playerCode }) => starts(first, playerCode));
  return sameMen ? first : fit;
}

/** Cells by how near they are to the starter's own: his area first, then the nearest, the deeper of
 *  two as near; in an area, the nearest lane, then left first. */
const byNearness = (starter: Cell) => (one: Cell, other: Cell) => {
  const rows = (cell: Cell) => AREAS.indexOf(cell.area) - AREAS.indexOf(starter.area);
  const lanes = (cell: Cell) => Math.abs(LANES.indexOf(cell.lane) - LANES.indexOf(starter.lane));
  return Math.abs(rows(one)) - Math.abs(rows(other)) || rows(one) - rows(other) || lanes(one) - lanes(other) || LANES.indexOf(one.lane) - LANES.indexOf(other.lane);
};

/** A starter moved into `cell` of `cells`: he keeps the role he plays where the new slot offers it
 *  too and he may take it (S05.29), given or his old slot's first, and starts on his best-star role
 *  there among those he may take where not, or where he stood out of position, on no role. */
function movedInto(starter: Starter, cell: Cell, cells: readonly Cell[], ratingsOf: RatingsOf, positionsOf: PositionsOf): Starter {
  const playing = roleIn(starter, starter.role).key;
  const positions = positionsOf(starter.playerCode);
  if (isOutOfPosition(positions, starter) || !offersRole(cell, playing, cells) || !takesRoleAt(positions, cell, playing)) return droppedInto(starter.playerCode, cell, cells, ratingsOf, positionsOf);
  const role = starter.role ?? (playing === rolesOfSlot(cell, cells)[0].key ? undefined : playing);
  return { playerCode: starter.playerCode, area: cell.area, lane: cell.lane, ...(role !== undefined && { role }) };
}

/** Cells by how he'd rather have them (spec/05 `S05.89`): the one he stands in, then his own area,
 *  a slot of his own position there first, then the nearest. */
const byChoice = (starter: Starter, positionsOf: PositionsOf) => (one: Cell, other: Cell) => {
  const last = (is: (cell: Cell) => boolean) => Number(!is(one)) - Number(!is(other));
  return (
    last((cell) => sameCell(cell, starter)) ||
    last((cell) => cell.area === starter.area) ||
    last((cell) => playsOwnPosition(positionsOf(starter.playerCode), cell)) ||
    byNearness(starter)(one, other)
  );
};

/** What a man in a cell is worth to the reshaped eleven (`S05.102`), each step outweighing all below
 *  it over a whole side: a slot filled; a starter kept, by his place in the order they go in; off the
 *  bench, a fit one (`S05.90`, `S05.107`); a man who plays his slot; then, off the bench, his place in
 *  the bench order; and least, which of his cells a starter would rather have. */
const FILLED = 1e12;
const KEPT = 1e10;
const FIT = 1e8;
const PLAYS_IT = 1e6;
const BENCH_ORDER = 1e3;

/** The starters by how sure each is of a place when the shape can't keep them all (`S05.102`), the
 *  surest first: the fit before the out, then the most points this season, then as before: those
 *  whose cell the shape keeps, back to front. */
function surestFirst(draft: EditedLineup, cells: readonly Cell[], { isOut = nobody, seasonPointsOf }: ReshapeRules): Starter[] {
  const points = ({ playerCode }: Starter) => seasonPointsOf?.(playerCode) ?? 0;
  const moves = (starter: Starter) => Number(!cells.some((cell) => sameCell(cell, starter)));
  return startersInOrder(draft).toSorted(
    (one, other) => Number(isOut(one.playerCode)) - Number(isOut(other.playerCode)) || points(other) - points(one) || moves(one) - moves(other),
  );
}

/** The lineup on a preset's cells by best fit (Craig, 10 Nov 2026; #1025): the most cells filled, by
 *  as many of the starters as may stand in them, out of position before one is benched, the surest
 *  of them where some must go (`surestFirst`; `S05.102`). Of those, as many as can be in cells they
 *  play, each in the cell he'd rather have (`byChoice`). Then the bench, the fit before the out though
 *  a starter or he himself stands out of position for it (`S05.107`), one who plays the cell before
 *  one out of position, in bench order. Anyone left over goes to the bench,
 *  starters first, back to front, then the bench as it was. */
function bestFit(draft: EditedLineup, cells: readonly Cell[], rules: ReshapeRules, ratingsOf: RatingsOf): EditedLineup {
  const { positionsOf, isOut = nobody } = rules;
  const surest = surestFirst(draft, cells, rules);
  const players: { playerCode: number; starter?: Starter }[] = [
    ...startersInOrder(draft).map((starter) => ({ playerCode: starter.playerCode, starter })),
    ...draft.bench.map((playerCode) => ({ playerCode })),
  ];
  /** Each starter's cells, the one he'd rather have first. */
  const choices = new Map(surest.map((starter) => [starter, cells.toSorted(byChoice(starter, positionsOf))]));
  const worth = ({ playerCode, starter }: (typeof players)[number], cell: Cell): number | null => {
    if (!mayStand(positionsOf(playerCode), cell)) return null;
    const placed = FILLED + (playsCell(positionsOf(playerCode), cell) ? PLAYS_IT : 0);
    if (starter === undefined) return placed + (isOut(playerCode) ? 0 : FIT) + (draft.bench.length - draft.bench.indexOf(playerCode)) * BENCH_ORDER;
    const stays = sameCell(cell, starter) ? cells.length : 0;
    return placed + (surest.length - surest.indexOf(starter)) * KEPT + stays + cells.length - choices.get(starter)!.indexOf(cell);
  };
  const cellOf = new Map(mostValuePairs(players, cells.toSorted(byPitchOrder), worth).pairs);
  const starters = players.flatMap((player) => {
    const cell = cellOf.get(player);
    if (cell === undefined) return [];
    return [player.starter === undefined ? droppedInto(player.playerCode, cell, cells, ratingsOf, positionsOf) : movedInto(player.starter, cell, cells, ratingsOf, positionsOf)];
  });
  return { starters, bench: players.filter((player) => !cellOf.has(player)).map(({ playerCode }) => playerCode) };
}

/** Each starter in his own area first, then the nearest he plays, then the bench into what's free.
 *  One whose own cell the shape keeps stays in it, and of the rest, a man in his own position goes
 *  before one filling in (spec/05 `S05.89`). */
function ownAreaFirst(draft: EditedLineup, cells: readonly Cell[], { positionsOf, isOut = nobody }: ReshapeRules, ratingsOf: RatingsOf): EditedLineup {
  const free = [...cells];
  const starters: Starter[] = [];
  const own = (playerCode: number, cell: Cell) => playsOwnPosition(positionsOf(playerCode), cell);
  let unplaced = startersInOrder(draft);
  /** Each starter still unplaced into the nearest free cell he plays that `fits` him. */
  const place = (fits: (starter: Starter, cell: Cell) => boolean) => {
    unplaced = unplaced.filter((starter) => {
      const cell = free.filter((each) => playsCell(positionsOf(starter.playerCode), each) && fits(starter, each)).toSorted(byNearness(starter))[0];
      if (cell === undefined) return true;
      free.splice(free.indexOf(cell), 1);
      starters.push(movedInto(starter, cell, cells, ratingsOf, positionsOf));
      return false;
    });
  };
  const inHisArea = (starter: Starter, cell: Cell) => cell.area === starter.area;
  place(sameCell);
  // His own area first for everyone, so no one moved across takes a cell its own player needed.
  place((starter, cell) => inHisArea(starter, cell) && own(starter.playerCode, cell));
  place(inHisArea);
  place((starter, cell) => own(starter.playerCode, cell));
  place(() => true);
  let bench = [...unplaced.map(({ playerCode }) => playerCode), ...draft.bench];
  const fit = (playerCode: number) => !isOut(playerCode);
  for (const fits of [(playerCode: number, cell: Cell) => fit(playerCode) && own(playerCode, cell), fit, own, () => true]) {
    bench = bench.filter((playerCode) => {
      const cell = free.toSorted(byPitchOrder).find((each) => playsCell(positionsOf(playerCode), each) && fits(playerCode, each));
      if (cell === undefined) return true;
      free.splice(free.indexOf(cell), 1);
      starters.push(droppedInto(playerCode, cell, cells, ratingsOf, positionsOf));
      return false;
    });
  }
  return { starters, bench };
}
