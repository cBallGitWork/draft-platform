// The lineup reshaped to a preset's cells (spec/05; Craig, 26 Oct, 1 Nov and 10 Nov 2026; #1025):
// own area first, and best fit where that leaves a starter out or a slot empty. Pure; a preset,
// a classic formation and a saved plan all reshape the pitch through it.

import { AREAS, byPitchOrder, LANES, playsCell, playsOwnPosition, sameCell, type Cell } from "../../../convex/lineup/pitch";
import { offersRole, roleIn, rolesOfSlot, takesRole } from "../../../convex/lineup/roles";
import { droppedInto, onStandingCells, starts, startersInOrder, type EditedLineup, type ReshapeRules, type PositionsOf, type RatingsOf, type Starter } from "./lineupEdits";
import { matchedCells } from "./matching";

/** The lineup reshaped to a preset's cells (spec/05; Craig, 26 Oct and 1 Nov 2026): each starter,
 *  back to front, moves to a free cell of the shape he plays in his own area: the one he stands in,
 *  else one of his own position (`S05.89`), else the nearest lane to his own. Anyone the shape has no room for there then takes the free cell he plays in the
 *  nearest area, the deeper on a tie; anyone left over goes to the front of the bench, in that
 *  order. Then each bench player, in bench order, takes the first free cell he plays, back to
 *  front (Craig, 1 Nov 2026; #1025), one who is out only where no fit one can (`S05.90`); cells still empty are the shape's slots to fill. Only when
 *  that leaves a starter out or a slot empty does it place everyone by best fit instead, taken
 *  where it starts more of the eleven or fills more of the shape (`bestFit`; Craig, 10 Nov 2026,
 *  on #1025). One whose new slot doesn't offer his role starts on his best-star role there (Craig,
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
  if (role === undefined || !offersRole(starter, role, cells) || !takesRole(positionsOf(starter.playerCode), role)) return starter;
  const { playerCode, area, lane } = starter;
  return { playerCode, area, lane, ...(role !== rolesOfSlot(starter, cells)[0].key && { role }) };
}

const nobody = () => false;

/** Everyone placed on the preset's cells, each on the role `movedInto` or `droppedInto` gives him. */
function placedOn(draft: EditedLineup, cells: readonly Cell[], rules: ReshapeRules, ratingsOf: RatingsOf): EditedLineup {
  const first = ownAreaFirst(draft, cells, rules, ratingsOf);
  const kept = (shaped: EditedLineup) => draft.starters.filter(({ playerCode }) => starts(shaped, playerCode)).length;
  if (first.starters.length === cells.length && kept(first) === draft.starters.length) return first;
  const fit = bestFit(draft, cells, rules, ratingsOf);
  return fit.starters.length > first.starters.length || kept(fit) > kept(first) ? fit : first;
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
 *  there among those he may take where not. */
function movedInto(starter: Starter, cell: Cell, cells: readonly Cell[], ratingsOf: RatingsOf, positionsOf: PositionsOf): Starter {
  const playing = roleIn(starter, starter.role).key;
  if (!offersRole(cell, playing, cells) || !takesRole(positionsOf(starter.playerCode), playing)) return droppedInto(starter.playerCode, cell, cells, ratingsOf, positionsOf);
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

/** The lineup on a preset's cells by best fit (Craig, 10 Nov 2026; #1025): the most cells filled,
 *  the starters whose cell the shape keeps and then the rest, each back to front, surest of a
 *  place, each the cell he'd rather have (`byChoice`), the fewest moved where some must,
 *  then the bench in bench order, the fit first, each the first free cell he plays, back to front. Anyone left
 *  over goes to the bench, starters first, back to front, then the bench as it was. */
function bestFit(draft: EditedLineup, cells: readonly Cell[], { positionsOf, isOut = nobody }: ReshapeRules, ratingsOf: RatingsOf): EditedLineup {
  const plays = (playerCode: number) => cells.filter((cell) => playsCell(positionsOf(playerCode), cell));
  const players: { playerCode: number; starter?: Starter }[] = [
    ...startersInOrder(draft).map((starter) => ({ playerCode: starter.playerCode, starter })),
    ...draft.bench.map((playerCode) => ({ playerCode })),
  ];
  // A starter whose cell the shape keeps goes first, so he holds it unless moving him starts more
  // (`S05.89`; #4204); the bench's men who are out come last, so one comes on only where no fit one can.
  const last = ({ playerCode, starter }: (typeof players)[number]) =>
    starter === undefined ? 1 + Number(isOut(playerCode)) : Number(!cells.some((cell) => sameCell(cell, starter)));
  const byFitness = players.toSorted((one, other) => last(one) - last(other));
  const cellOf = matchedCells(byFitness, ({ playerCode, starter }) => plays(playerCode).toSorted(starter === undefined ? byPitchOrder : byChoice(starter, positionsOf)));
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
