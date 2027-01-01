// The pitch a lineup stands on (spec/05, The pitch; #8), and which of its cells each position plays
// (spec/06, The labels). Both are the product's, the same in every league, so they are constants.
// How many may stand in each area is a league's rule, and lives in ./lineup.ts's arguments.

import type { Position } from "../positions/positionTables";
import type { Line } from "../shared/lineNames";

/** Back to front. */
export const AREAS = [
  "goalkeeper",
  "defence",
  "defensiveMidfield",
  "midfield",
  "attackingMidfield",
  "attack",
] as const;
export type Area = (typeof AREAS)[number];

/** Left to right, across every area, the goalkeeper's included. */
export const LANES = ["left", "leftCentre", "centre", "rightCentre", "right"] as const;
export type Lane = (typeof LANES)[number];

/** One player stands in a cell. */
export interface Cell {
  area: Area;
  lane: Lane;
}

/** The two flanks, in every area. */
export const WIDE_LANES: readonly Lane[] = ["left", "right"];

/** The lanes between the wide ones. */
const MIDDLE_LANES: readonly Lane[] = LANES.filter((lane) => !WIDE_LANES.includes(lane));

/** The keeper's area of the pitch, and the position that plays it. */
export const GOALKEEPER_AREA = "goalkeeper" satisfies Area;
export const KEEPER_POSITION = "GK" satisfies Position;

/** The area's cells in these lanes. */
export const cellsOf = (area: Area, lanes: readonly Lane[]): Cell[] => lanes.map((lane) => ({ area, lane }));

/** Every cell of the pitch, back to front, then left to right. */
export const ALL_CELLS: readonly Cell[] = AREAS.flatMap((area) => cellsOf(area, LANES));

/** A cell as one string, for a set or a map of cells, and to name it in a message. */
export const cellKey = ({ area, lane }: Cell): string => `${area}/${lane}`;

/** Whether two cells, or two placements, name the same area and lane. */
export const sameCell = (one: { area: string; lane: string }, other: { area: string; lane: string }): boolean =>
  one.area === other.area && one.lane === other.lane;

/** Whether two sets of cells make the same formation: as many cells, each of one in the other, in
 *  any order. The one test a preset's name, its default instructions, a classic formation's shape and the
 *  Formation key all read. */
export const sameShape = (one: readonly Cell[], other: readonly Cell[]): boolean =>
  one.length === other.length && one.every((cell) => other.some((each) => sameCell(each, cell)));

/** Whether every one of these cells is one of the shape's: the shape itself, or it with a slot left
 *  empty (spec/05 `S05.49`). */
export const withinShape = (cells: readonly { area: string; lane: string }[], shape: readonly { area: string; lane: string }[]): boolean =>
  cells.length <= shape.length && cells.every((cell) => shape.some((each) => sameCell(each, cell)));

/** The pitch's order for a sort, ALL_CELLS's: back to front, then left to right. */
export const byPitchOrder = (one: Cell, other: Cell): number =>
  AREAS.indexOf(one.area) - AREAS.indexOf(other.area) || LANES.indexOf(one.lane) - LANES.indexOf(other.lane);

/** How many of these cells stand in the defence row: the back, as the team instructions and a
 *  shape's back line count it (Craig, 6 Nov 2026, on #990). A wing back in a midfield row isn't one. */
export const backOf = (cells: readonly Cell[]): number => cells.filter((cell) => cell.area === "defence").length;

/** The backs two at the back and five at the back stand: Gung-ho's and two at the back's back line,
 *  and Park the bus's (spec/05, Team instructions). */
export const TWO_AT_THE_BACK_COUNT = 2;
export const FIVE_AT_THE_BACK_COUNT = 5;

/** The cell a placement held as data names, or null when its area or its lane isn't one of the
 *  pitch's: the one check every saved or sent spot goes through. */
export function cellOf(placement: { area: string; lane: string }): Cell | null {
  const area = AREAS.find((known) => known === placement.area);
  const lane = LANES.find((known) => known === placement.lane);
  return area === undefined || lane === undefined ? null : { area, lane };
}

/** The cell of a placement an earlier check has already found on the pitch; one that isn't is a bug. */
export function heldCell(placement: { area: string; lane: string }): Cell {
  const cell = cellOf(placement);
  if (cell === null) throw new Error(`No cell ${placement.area}, ${placement.lane}`);
  return cell;
}

const wholeArea = (area: Area): Cell[] => cellsOf(area, LANES);

type Spots = Record<Position, readonly Cell[]>;
type FillIns = Partial<Spots>;

/** Each position's natural spots: its own slots, and only those of a job nearly the same (spec/06
 *  `S06.6`; Craig, 1 Jan 2027: "It's also what makes players unique"). A man who plays more has more
 *  positions on his list. Attack's wide lanes are strikers' slots (`positionOfSlot`). */
const PLAYABLE_CELLS: Spots = {
  GK: wholeArea("goalkeeper"),
  CB: wholeArea("defence"),
  FB: wholeArea("defence"),
  // There is no wing-back row: a wing back's own slots are the wide lanes of defensive midfield.
  WB: [...wholeArea("defence"), ...cellsOf("defensiveMidfield", WIDE_LANES)],
  // A holding midfielder also plays the midfield row: "every CDM can play CM" (Craig, 1 Nov 2026).
  CDM: [...cellsOf("defensiveMidfield", MIDDLE_LANES), ...cellsOf("midfield", MIDDLE_LANES)],
  CM: cellsOf("midfield", MIDDLE_LANES),
  // The two wide midfield rows share their wide men: "any winger can play WM" (Craig, 1 Jan 2027).
  WM: [...cellsOf("midfield", WIDE_LANES), ...cellsOf("attackingMidfield", WIDE_LANES)],
  W: [...cellsOf("midfield", WIDE_LANES), ...cellsOf("attackingMidfield", WIDE_LANES)],
  // Up front as false 9 only (roles.ts's takesRole): "any AM" (Craig, 9 Nov 2026, on #1196).
  CAM: [...cellsOf("attackingMidfield", MIDDLE_LANES), ...cellsOf("attack", MIDDLE_LANES)],
  SS: [...cellsOf("attackingMidfield", MIDDLE_LANES), ...wholeArea("attack")],
  ST: wholeArea("attack"),
};

/** The spots that come after a position's own area, as an auto-sub and in his stars: a full-back's
 *  at wing back (`S06.23`). */
const FILL_IN_CELLS: FillIns = { FB: cellsOf("defensiveMidfield", WIDE_LANES) };

/** The spots as they were until men could play out of position, for a gameweek whose deadline passed
 *  before then, so its points never move (`playedCellBefore`). Never changed. */
const PLAYABLE_CELLS_BEFORE: Spots = {
  GK: wholeArea("goalkeeper"),
  CB: wholeArea("defence"),
  FB: wholeArea("defence"),
  WB: [...wholeArea("defence"), ...cellsOf("defensiveMidfield", WIDE_LANES), ...cellsOf("midfield", WIDE_LANES)],
  CDM: [...wholeArea("defensiveMidfield"), ...wholeArea("midfield")],
  CM: wholeArea("midfield"),
  WM: [...wholeArea("midfield"), ...cellsOf("attackingMidfield", WIDE_LANES)],
  CAM: [...wholeArea("attackingMidfield"), ...wholeArea("attack")],
  W: [...cellsOf("midfield", WIDE_LANES), ...wholeArea("attackingMidfield")],
  SS: [...wholeArea("attackingMidfield"), ...wholeArea("attack")],
  ST: wholeArea("attack"),
};
const FILL_IN_CELLS_BEFORE: FillIns = {
  CM: [...cellsOf("defensiveMidfield", MIDDLE_LANES), ...cellsOf("attackingMidfield", MIDDLE_LANES)],
  ST: cellsOf("attackingMidfield", MIDDLE_LANES),
};

/** The positions a slot can be, back to front: every label but SS, who has no slot of his own
 *  (shadow striker is a role, spec/05). */
export const SLOT_POSITIONS = ["GK", "FB", "CB", "WB", "CDM", "WM", "CM", "W", "CAM", "ST"] as const satisfies readonly Position[];
export type SlotPosition = (typeof SLOT_POSITIONS)[number];

/** Each area's position in its wide lanes and in its centre lanes (spec/14, How a rule scores). */
const SLOT_POSITION_BY_AREA: Record<Area, { wide: SlotPosition; centre: SlotPosition }> = {
  goalkeeper: { wide: "GK", centre: "GK" },
  defence: { wide: "FB", centre: "CB" },
  defensiveMidfield: { wide: "WB", centre: "CDM" },
  midfield: { wide: "WM", centre: "CM" },
  attackingMidfield: { wide: "W", centre: "CAM" },
  attack: { wide: "ST", centre: "ST" },
};

/** The position of the slot at this cell, left and right alike: what a rule priced by position
 *  prices (spec/14). */
export function positionOfSlot({ area, lane }: Cell): SlotPosition {
  return SLOT_POSITION_BY_AREA[area][WIDE_LANES.includes(lane) ? "wide" : "centre"];
}

/** The support-striker role's key (roles.ts's shadow striker in the centre attacking midfield):
 *  saved with a lineup, so never renamed. */
export const SUPPORT_STRIKER_ROLE = "attackingMidfieldShadowStriker";

/** What a slot's label reads: its position, or SS for the support striker. */
export type SlotLabel = SlotPosition | "SS";

/** The label the screens show on the slot at this cell, played in the role with this key (spec/06
 *  `S06.10`): SS for the support-striker role behind the striker, its position otherwise. Display
 *  only: scoring prices the slot's position (`positionOfSlot`), never this. */
export function slotLabelOf(cell: Cell, role: string): SlotLabel {
  const position = positionOfSlot(cell);
  return position === "CAM" && role === SUPPORT_STRIKER_ROLE ? "SS" : position;
}

/** The area each slot position plays in: each is in exactly one (spec/14's table). */
export const AREA_OF_POSITION: Readonly<Record<SlotPosition, Area>> = Object.fromEntries(
  AREAS.flatMap((area) => Object.values(SLOT_POSITION_BY_AREA[area]).map((position) => [position, area])),
) as Record<SlotPosition, Area>;

const reaches = (cells: readonly Cell[], area: Area) => cells.some((cell) => cell.area === area);

const onlyFillsInWith = (spots: Spots, fillIns: FillIns, positions: readonly Position[], area: Area): boolean =>
  positions.some((position) => reaches(fillIns[position] ?? [], area)) && !positions.some((position) => reaches(spots[position], area));

/** Whether these positions play the area only by filling in there (`FILL_IN_CELLS`), as a full-back
 *  does at wing back. */
export const onlyFillsIn = (positions: readonly Position[], area: Area): boolean => onlyFillsInWith(PLAYABLE_CELLS, FILL_IN_CELLS, positions, area);

/** `onlyFillsIn` for a gameweek whose deadline passed before men could play out of position. */
export const onlyFilledInBefore = (positions: readonly Position[], area: Area): boolean =>
  onlyFillsInWith(PLAYABLE_CELLS_BEFORE, FILL_IN_CELLS_BEFORE, positions, area);

/** The areas a player with these positions plays any cell of, back to front: a wing back's are
 *  defence and defensive midfield. One he only fills in comes last. */
export function areasOf(positions: readonly Position[]): Area[] {
  return [
    ...AREAS.filter((area) => positions.some((position) => reaches(PLAYABLE_CELLS[position], area))),
    ...AREAS.filter((area) => onlyFillsIn(positions, area)),
  ];
}

const playsWith = (spots: Spots, fillIns: FillIns, positions: readonly Position[], cell: Cell): boolean =>
  positions.some((position) => [...spots[position], ...(fillIns[position] ?? [])].some((playable) => sameCell(playable, cell)));

/** Whether a player with these positions plays this cell: a natural spot of his, where he has its
 *  roles, its stars and its points. Any one position is enough, and one still unconfirmed counts
 *  the same (spec/06, New signings). Where he may stand besides is `mayStand`. */
export const playsCell = (positions: readonly Position[], cell: Cell): boolean => playsWith(PLAYABLE_CELLS, FILL_IN_CELLS, positions, cell);

/** `playsCell` as it was before men could play out of position, for a gameweek whose deadline passed
 *  then. */
export const playedCellBefore = (positions: readonly Position[], cell: Cell): boolean =>
  playsWith(PLAYABLE_CELLS_BEFORE, FILL_IN_CELLS_BEFORE, positions, cell);

/** The areas nobody stands in out of position (spec/06 `S06.20`): only keepers play in goal, and only
 *  defenders in defence. */
const NATURAL_ONLY_AREAS: readonly Area[] = [GOALKEEPER_AREA, "defence"];

/** The furthest row from his own a man fills in at (spec/06 `S06.26`; Craig, 1 Jan 2027). */
const MOST_ROWS_AWAY = 1;

/** Who never fills in: "haaland should just be a FWD never played anywhere else" (`S06.20`; Craig, 1
 *  Jan 2027). A man with another position fills in from that one. */
const NEVER_FILLS_IN: Position = "ST";

/** How many rows this area is from a position's own: a second striker's, who has no slot of his own,
 *  is the attacking midfield row (`S06.26`). */
const rowsFromOwn = (position: Position, area: Area): number =>
  Math.abs(AREAS.indexOf(area) - AREAS.indexOf(position === "SS" ? "attackingMidfield" : AREA_OF_POSITION[position]));

/** Whether he may stand in this cell at all (spec/06 `S06.20`): one he plays, or, for an outfield man,
 *  out of position, one in midfield or attack no more than a row from any of his own (`S06.26`), a
 *  striker's apart. A man with no position stands nowhere. */
export const mayStand = (positions: readonly Position[], cell: Cell): boolean =>
  playsCell(positions, cell) ||
  (!NATURAL_ONLY_AREAS.includes(cell.area) && !positions.includes(KEEPER_POSITION) && positions.some((position) => position !== NEVER_FILLS_IN && rowsFromOwn(position, cell.area) <= MOST_ROWS_AWAY));

/** Whether he stands in this cell out of position: he takes no role there and scores as his own
 *  position (spec/06 `S06.21`). A man with no position isn't: he plays nothing to be out of. `plays` is
 *  `playedCellBefore` for a gameweek from before then. */
export const isOutOfPosition = (positions: readonly Position[], cell: Cell, plays: typeof playsCell = playsCell): boolean =>
  positions.length > 0 && !plays(positions, cell);

/** Whether this cell's slot is one of his own positions, not only one he can fill in (spec/05
 *  `S05.89`): a centre-back's is a centre-back's slot, never a full-back's. A second striker has no
 *  slot of his own (SLOT_POSITIONS), so each he can fill counts. */
export function playsOwnPosition(positions: readonly Position[], cell: Cell): boolean {
  return positions.some((position) => (position === "SS" ? playsCell([position], cell) : position === positionOfSlot(cell)));
}

/** The first cell of the pitch whose slot is this position's. */
const slotCellOf = (position: SlotPosition): Cell => ALL_CELLS.find((cell) => positionOfSlot(cell) === position)!;

/** Where a man out of position is priced (spec/06 `S06.21`): a slot of each of his own positions, in
 *  their order. A second striker, who has no slot of his own, scores as the two he plays: behind the
 *  striker and up front (`S06.9`). */
export const ownCellsOf = (positions: readonly Position[]): Cell[] =>
  [...new Set(positions.flatMap((position): SlotPosition[] => (position === "SS" ? ["CAM", "ST"] : [position])))].map(slotCellOf);

/** Where a player is priced in a classic league: his line's own area, in its centre lane. */
export const LINE_CELL: Readonly<Record<Line, Cell>> = {
  GK: { area: "goalkeeper", lane: "centre" },
  DEF: { area: "defence", lane: "centre" },
  CM: { area: "midfield", lane: "centre" },
  AM: { area: "attackingMidfield", lane: "centre" },
  FWD: { area: "attack", lane: "centre" },
};

/** The line a man in `area` plays by where he has none of his own: his slot's row on a classic pitch. */
export const LINE_OF_AREA: Readonly<Record<Area, Line>> = { goalkeeper: "GK", defence: "DEF", defensiveMidfield: "CM", midfield: "CM", attackingMidfield: "AM", attack: "FWD" };
