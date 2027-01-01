import { expect, test } from "vitest";
import {
  ALL_CELLS,
  AREAS,
  areasOf,
  backOf,
  byPitchOrder,
  cellKey,
  cellOf,
  heldCell,
  isOutOfPosition,
  LANES,
  mayStand,
  playedCellBefore,
  playsCell,
  positionOfSlot,
  sameCell,
  sameShape,
  SLOT_POSITIONS,
  slotLabelOf,
  type Area,
  type Cell,
  WIDE_LANES,
} from "../../../convex/lineup/pitch";
import type { Placement } from "../../../convex/lineup/lineup";
import { POSITIONS, type Position } from "../../../convex/positions/positionTables";

type WholeAreaPosition = Exclude<Position, "FB" | "WB" | "CDM" | "CM" | "WM" | "CAM" | "W" | "SS" | "ST">;

/** spec/06, The labels: the areas each position plays, every lane of them. Those
 *  who play only some lanes of an area have their own tests below. */
const SPEC_AREAS: Record<WholeAreaPosition, Area[]> = {
  GK: ["goalkeeper"],
  CB: ["defence"],
};

const MIDDLE = ["leftCentre", "centre", "rightCentre"];

/** Every cell of the grid a position plays, as "area lane". */
function cellsPlayedBy(position: Position): string[] {
  return AREAS.flatMap((area) =>
    LANES.filter((lane) => playsCell([position], { area, lane })).map((lane) => `${area} ${lane}`),
  );
}

const WHOLE_AREA_POSITIONS = POSITIONS.filter((position): position is WholeAreaPosition => position in SPEC_AREAS);

test.each(WHOLE_AREA_POSITIONS)("%s plays every cell of its areas and no other", (position) => {
  const expected = SPEC_AREAS[position].flatMap((area) => LANES.map((lane) => `${area} ${lane}`));

  expect(cellsPlayedBy(position)).toEqual(expected);
});

// "any winger can play WM" (Craig, 1 Jan 2027).
test.each<Position>(["W", "WM"])("S06.6 S06.25: a %s plays the wide lanes of midfield and attacking midfield, and no other", (position) => {
  expect(cellsPlayedBy(position)).toEqual(["midfield left", "midfield right", "attackingMidfield left", "attackingMidfield right"]);
});

test("S06.6: a wing back plays defence and the wide lanes of defensive midfield, and no other", () => {
  expect(cellsPlayedBy("WB")).toEqual([...LANES.map((lane) => `defence ${lane}`), "defensiveMidfield left", "defensiveMidfield right"]);
});

// "haaland should just be a FWD never played anywhere else" (Craig, 1 Jan 2027).
test("S06.6 S06.18: a forward plays attack, and no other", () => {
  expect(cellsPlayedBy("ST")).toEqual(LANES.map((lane) => `attack ${lane}`));
});

test("S06.6 S06.19: a central midfielder plays the middle of midfield, and no other", () => {
  expect(cellsPlayedBy("CM")).toEqual(MIDDLE.map((lane) => `midfield ${lane}`));
});

test("S06.23: a full-back plays defence and wing back, the wide lanes of defensive midfield, and no other", () => {
  expect(cellsPlayedBy("FB")).toEqual([...LANES.map((lane) => `defence ${lane}`), "defensiveMidfield left", "defensiveMidfield right"]);
});

// "Every CDM can play CM" (Craig, 1 Nov 2026), and no further: a tester's 4-1-4-1 put João Pedro at DM.
test("S06.23 S06.25: a defensive midfielder plays the middle of his own row and midfield, and no other", () => {
  expect(cellsPlayedBy("CDM")).toEqual([...MIDDLE.map((lane) => `defensiveMidfield ${lane}`), ...MIDDLE.map((lane) => `midfield ${lane}`)]);
});

// Up front as false 9 only (`S06.6`; roles.ts's takesRole): "any AM" (Craig, 9 Nov 2026, on #1196).
test("S06.23 S06.25: an attacking midfielder plays the middle of his own row and attack, and no other", () => {
  expect(cellsPlayedBy("CAM")).toEqual([
    ...MIDDLE.map((lane) => `attackingMidfield ${lane}`),
    ...MIDDLE.map((lane) => `attack ${lane}`),
  ]);
});

test("S06.9 S06.25: a second striker plays attack and the middle of attacking midfield, and no other", () => {
  expect(cellsPlayedBy("SS")).toEqual([...MIDDLE.map((lane) => `attackingMidfield ${lane}`), ...LANES.map((lane) => `attack ${lane}`)]);
});

test.each<[string, Position[], Area, boolean]>([
  ["Rice, a DM and CM, at wing back", ["CDM", "CM"], "defensiveMidfield", false],
  ["João Pedro, an AM and ST, on the wing", ["CAM", "ST"], "attackingMidfield", false],
  ["Palmer, an AM and W, on the wing", ["CAM", "W"], "attackingMidfield", true],
])("S06.25: %s", (_, positions, area, natural) => {
  for (const lane of WIDE_LANES) {
    expect(playsCell(positions, { area, lane })).toBe(natural);
    expect(isOutOfPosition(positions, { area, lane })).toBe(!natural);
    expect(mayStand(positions, { area, lane })).toBe(true);
  }
});

test("S06.25: between defence and attack only a man with a wide position plays a wide slot", () => {
  const PLAY_WIDE: Position[] = ["FB", "WB", "WM", "W"];
  for (const area of ["defensiveMidfield", "midfield", "attackingMidfield"] as const) {
    for (const lane of WIDE_LANES) {
      expect(POSITIONS.filter((position) => playsCell([position], { area, lane }) && !PLAY_WIDE.includes(position))).toEqual([]);
    }
  }
});

test("S06.18 S06.19 S06.24: the areas a squad's minimums count are his natural ones: a striker is no attacking midfielder", () => {
  expect((["CDM", "CM", "CAM", "SS", "ST", "W", "WB"] as const).map((position) => areasOf([position]))).toEqual([
    ["defensiveMidfield", "midfield"],
    ["midfield"],
    ["attackingMidfield", "attack"],
    ["attackingMidfield", "attack"],
    ["attack"],
    ["midfield", "attackingMidfield"],
    ["defence", "defensiveMidfield"],
  ]);
});

test("S06.6 S06.18 S06.19 S06.25: a gameweek played before men could play out of position keeps the spots it was played on", () => {
  const playedBy = (position: Position) => ALL_CELLS.filter((cell) => playedCellBefore([position], cell)).map(({ area, lane }) => `${area} ${lane}`);
  const row = (area: Area, lanes: readonly string[] = LANES) => lanes.map((lane) => `${area} ${lane}`);
  const WIDE = ["left", "right"];
  expect(playedBy("ST")).toEqual([...row("attackingMidfield", MIDDLE), ...row("attack")]);
  expect(playedBy("CM")).toEqual([...row("defensiveMidfield", MIDDLE), ...row("midfield"), ...row("attackingMidfield", MIDDLE)]);
  expect(playedBy("WB")).toEqual([...row("defence"), ...row("defensiveMidfield", WIDE), ...row("midfield", WIDE)]);
  expect(playedBy("FB")).toEqual(row("defence"));
  expect(playedBy("WM")).toEqual([...row("midfield"), ...row("attackingMidfield", WIDE)]);
  expect(playedBy("W")).toEqual([...row("midfield", WIDE), ...row("attackingMidfield")]);
  expect(playedBy("CAM")).toEqual([...row("attackingMidfield"), ...row("attack")]);
  expect(playedCellBefore(["CM"], { area: "midfield", lane: "left" })).toBe(true);
  expect(playedCellBefore(["CDM"], { area: "defensiveMidfield", lane: "right" })).toBe(true);
  expect(playedCellBefore(["CAM"], { area: "midfield", lane: "centre" })).toBe(false);
});

test("S06.23: their first area is still their own", () => {
  expect([["FB"], ["CDM"], ["CAM"]].map((positions) => areasOf(positions as Position[])[0])).toEqual(["defence", "defensiveMidfield", "attackingMidfield"]);
});

test("S06.23 S06.26: an AM and ST like João Pedro can't play DM, a DM can't play AM, and a DM and CM like Groß fills in at AM", () => {
  const holding: Cell = { area: "defensiveMidfield", lane: "centre" };
  const behindTheStriker: Cell = { area: "attackingMidfield", lane: "centre" };
  expect(mayStand(["CAM", "ST"], holding)).toBe(false);
  expect(mayStand(["CDM"], behindTheStriker)).toBe(false);
  expect([holding, { area: "midfield", lane: "centre" } as Cell, behindTheStriker].map((cell) => playsCell(["CDM", "CM"], cell))).toEqual([true, true, false]);
  expect(mayStand(["CDM", "CM"], behindTheStriker)).toBe(true);
});

// Craig, 1 Jan 2027: one row away at most, after a tester's 5-4-1 put Evanilson in wide midfield.
test.each([
  ["GK", []],
  ["CB", ["defensiveMidfield"]],
  ["FB", ["defensiveMidfield"]],
  ["WB", ["defensiveMidfield", "midfield"]],
  ["CDM", ["defensiveMidfield", "midfield"]],
  ["CM", ["defensiveMidfield", "midfield", "attackingMidfield"]],
  ["WM", ["defensiveMidfield", "midfield", "attackingMidfield"]],
  ["CAM", ["midfield", "attackingMidfield", "attack"]],
  ["W", ["midfield", "attackingMidfield", "attack"]],
  ["SS", ["midfield", "attackingMidfield", "attack"]],
  ["ST", []],
] as [Position, Area[]][])("S06.20 S06.26: a %s stands out of position no more than a row from his own, in %j, and elsewhere only where he plays", (position, rows) => {
  for (const cell of ALL_CELLS) expect(mayStand([position], cell), cellKey(cell)).toBe(rows.includes(cell.area) || playsCell([position], cell));
});

test("S06.20 S06.26: a man with several positions fills in from any of them but ST, which is up front or nothing", () => {
  const wideMidfield: Cell = { area: "midfield", lane: "left" };
  expect(mayStand(["ST"], wideMidfield)).toBe(false);
  expect(mayStand(["ST", "CAM"], wideMidfield)).toBe(true);
  for (const lane of LANES) expect([["ST"], ["CM", "ST"], ["CDM", "ST"]].map((positions) => mayStand(positions as Position[], { area: "attackingMidfield", lane }))).toEqual([false, true, false]);
});

test("S06.20: a man with no position stands nowhere, and none of his slots is out of position", () => {
  expect(ALL_CELLS.some((cell) => mayStand([], cell) || isOutOfPosition([], cell))).toBe(false);
});

test("S06.19: a central midfielder's first area is still midfield, and one who is also a defensive midfielder plays both as his own", () => {
  expect(areasOf(["CM"])).toEqual(["midfield"]);
  expect(areasOf(["CDM", "CM"])).toEqual(["defensiveMidfield", "midfield"]);
});

test("S06.18: a forward's first area is still attack, and one who is also an attacking midfielder plays both as his own", () => {
  expect(areasOf(["ST"])).toEqual(["attack"]);
  expect(areasOf(["CAM", "ST"])).toEqual(["attackingMidfield", "attack"]);
});

// A slot's position (spec/14, How a rule scores): from its area and lane, left and right alike.
test.each([
  ["goalkeeper", "GK", "GK"],
  ["defence", "FB", "CB"],
  ["defensiveMidfield", "WB", "CDM"],
  ["midfield", "WM", "CM"],
  ["attackingMidfield", "W", "CAM"],
  ["attack", "ST", "ST"],
] as const)("a slot in %s is %s in the wide lanes and %s in the three centre ones", (area, wide, centre) => {
  expect(LANES.map((lane) => positionOfSlot({ area, lane }))).toEqual([wide, centre, centre, centre, wide]);
});

// The slot behind the striker is labelled by the role played there (spec/06 `S06.10`), while
// scoring still prices it as CAM (spec/14).
test("S06.10: the centre attacking-midfield slot reads SS on the shadow striker and CAM on its other roles", () => {
  const centres = (["leftCentre", "centre", "rightCentre"] as const).map((lane): Cell => ({ area: "attackingMidfield", lane }));
  for (const cell of centres) {
    expect(slotLabelOf(cell, "attackingMidfieldShadowStriker")).toBe("SS");
    for (const role of ["numberTen", "carrier", "pressingTen"]) expect(slotLabelOf(cell, role)).toBe("CAM");
    expect(positionOfSlot(cell)).toBe("CAM");
  }
});

test("S06.10: every other slot reads its position, whatever the role", () => {
  for (const cell of ALL_CELLS.filter((each) => positionOfSlot(each) !== "CAM")) {
    expect(slotLabelOf(cell, "attackingMidfieldShadowStriker")).toBe(positionOfSlot(cell));
  }
});

test("every slot position is a position label, and SS is none of them", () => {
  expect(SLOT_POSITIONS.every((position) => POSITIONS.includes(position))).toBe(true);
  expect(SLOT_POSITIONS).not.toContain("SS");
});

test("the pitch's cells are its six areas by its five lanes, back to front and left to right", () => {
  expect(ALL_CELLS).toHaveLength(30);
  expect(ALL_CELLS[0]).toEqual({ area: "goalkeeper", lane: "left" });
  expect(ALL_CELLS[1]).toEqual({ area: "goalkeeper", lane: "leftCentre" });
  expect(ALL_CELLS[5]).toEqual({ area: "defence", lane: "left" });
  expect(ALL_CELLS.at(-1)).toEqual({ area: "attack", lane: "right" });
  expect(new Set(ALL_CELLS.map(cellKey)).size).toBe(30);
});

test("a cell's key is its area and lane, so a message naming it reads the same as before", () => {
  expect(cellKey({ area: "defensiveMidfield", lane: "rightCentre" })).toBe("defensiveMidfield/rightCentre");
});

test("a cell is on the pitch only when both its area and its lane are", () => {
  expect(cellOf({ area: "midfield", lane: "centre" })).toEqual({ area: "midfield", lane: "centre" });
  expect(cellOf({ area: "wingBack", lane: "centre" })).toBeNull();
  expect(cellOf({ area: "midfield", lane: "middle" })).toBeNull();
});

test("a placement already checked gives its cell, and one off the pitch is a bug that throws, naming it", () => {
  expect(heldCell({ area: "attack", lane: "left" })).toEqual({ area: "attack", lane: "left" });
  expect(() => heldCell({ area: "wingBack", lane: "left" })).toThrow("No cell wingBack, left");
});

test("two cells are the same only when both their area and their lane are, and a placement compares too", () => {
  expect(sameCell({ area: "midfield", lane: "centre" }, { area: "midfield", lane: "centre" })).toBe(true);
  expect(sameCell({ area: "midfield", lane: "centre" }, { area: "attack", lane: "centre" })).toBe(false);
  expect(sameCell({ area: "midfield", lane: "centre" }, { area: "midfield", lane: "left" })).toBe(false);
  const placement: Placement = { playerCode: 7, area: "midfield", lane: "centre" };
  expect(sameCell(placement, { area: "midfield", lane: "centre" })).toBe(true);
});

test("the pitch's order sorts the cells back to front, then left to right, as ALL_CELLS lists them", () => {
  expect(ALL_CELLS.toReversed().sort(byPitchOrder)).toEqual(ALL_CELLS);
});

test("two sets of cells make the same shape when they hold the same cells in any order, and no other", () => {
  const shape: Cell[] = [
    { area: "goalkeeper", lane: "centre" },
    { area: "defence", lane: "left" },
    { area: "attack", lane: "centre" },
  ];
  expect(sameShape(shape, shape.toReversed())).toBe(true);
  expect(sameShape(shape, shape.slice(1))).toBe(false);
  expect(sameShape(shape, [...shape.slice(1), { area: "midfield", lane: "centre" }])).toBe(false);
});

test("the back counts the defence row's cells only: a wing back in a midfield row isn't one", () => {
  const shape: Cell[] = [
    { area: "goalkeeper", lane: "centre" },
    { area: "defence", lane: "leftCentre" },
    { area: "defence", lane: "rightCentre" },
    { area: "defensiveMidfield", lane: "left" },
    { area: "midfield", lane: "right" },
  ];
  expect(backOf(shape)).toBe(2);
  expect(backOf([])).toBe(0);
});
