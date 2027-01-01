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
  LANES,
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

type WholeAreaPosition = Exclude<Position, "WB" | "W" | "WM" | "CM" | "ST">;

/** spec/06, The labels: the areas each position plays, every lane of them. The wing back, the
 *  wingers, the central midfielder and the forward, who play only some lanes of an area, have their own tests below. */
const SPEC_AREAS: Record<WholeAreaPosition, Area[]> = {
  GK: ["goalkeeper"],
  CB: ["defence"],
  FB: ["defence"],
  // "Every CDM can play CM" (Craig, 1 Nov 2026).
  CDM: ["defensiveMidfield", "midfield"],
  // Up front as false 9 only (`S06.6`; roles.ts's takesRole): "any AM" (Craig, 9 Nov 2026, on #1196).
  CAM: ["attackingMidfield", "attack"],
  SS: ["attackingMidfield", "attack"],
};

/** Every cell of the grid a position plays, as "area lane". */
function cellsPlayedBy(position: Position): string[] {
  return AREAS.flatMap((area) =>
    LANES.filter((lane) => playsCell([position], { area, lane })).map((lane) => `${area} ${lane}`),
  );
}

const WHOLE_AREA_POSITIONS = POSITIONS.filter((position): position is WholeAreaPosition => position !== "WB" && position !== "W" && position !== "WM" && position !== "CM" && position !== "ST");

test.each(WHOLE_AREA_POSITIONS)("%s plays every cell of its areas and no other", (position) => {
  const expected = SPEC_AREAS[position].flatMap((area) => LANES.map((lane) => `${area} ${lane}`));

  expect(cellsPlayedBy(position)).toEqual(expected);
});

// "yes" (Craig, 1 Nov 2026; #1025): a W fills wide-midfield slots, a WM wide attacking-midfield ones.
test("a winger plays attacking midfield and the wide lanes of midfield, and no other", () => {
  expect(cellsPlayedBy("W")).toEqual(["midfield left", "midfield right", ...LANES.map((lane) => `attackingMidfield ${lane}`)]);
});

test("a wide midfielder plays midfield and the wide lanes of attacking midfield, and no other", () => {
  expect(cellsPlayedBy("WM")).toEqual([...LANES.map((lane) => `midfield ${lane}`), "attackingMidfield left", "attackingMidfield right"]);
});

test("a wing back plays defence and the wide lanes of the two midfield rows, and no other", () => {
  expect(cellsPlayedBy("WB")).toEqual([
    ...LANES.map((lane) => `defence ${lane}`),
    "defensiveMidfield left",
    "defensiveMidfield right",
    "midfield left",
    "midfield right",
  ]);
});

test("S06.6 S06.18: a forward plays attack and the middle behind the striker, never the wide slots there, and no other", () => {
  expect(cellsPlayedBy("ST")).toEqual(["attackingMidfield leftCentre", "attackingMidfield centre", "attackingMidfield rightCentre", ...LANES.map((lane) => `attack ${lane}`)]);
  for (const lane of WIDE_LANES) expect(playsCell(["ST"], { area: "attackingMidfield", lane })).toBe(false);
});

test("S06.6 S06.19: a central midfielder plays midfield and the middle of the rows either side of it, never their wide slots, and no other", () => {
  const middle = ["leftCentre", "centre", "rightCentre"];
  expect(cellsPlayedBy("CM")).toEqual([...middle.map((lane) => `defensiveMidfield ${lane}`), ...LANES.map((lane) => `midfield ${lane}`), ...middle.map((lane) => `attackingMidfield ${lane}`)]);
});

test("S06.19: a central midfielder's first area is still midfield, and one who is also a defensive midfielder plays both as his own", () => {
  expect(areasOf(["CM"])).toEqual(["midfield", "defensiveMidfield", "attackingMidfield"]);
  expect(areasOf(["CDM", "CM"])).toEqual(["defensiveMidfield", "midfield", "attackingMidfield"]);
});

test("S06.18: a forward's first area is still attack, and one who is also an attacking midfielder plays both as his own", () => {
  expect(areasOf(["ST"])).toEqual(["attack", "attackingMidfield"]);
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
