import { expect, test } from "vitest";
import { matchStarts } from "../../../convex/football/feed/sportmonksPositions";
import { cardOpensAt } from "../../../convex/gameweekScorer/cardPoints";
import { FORMATION_PLACES, formationPosition, isDrawn, labelPositions, ourPositions, placePosition, POSITIONS, positionRank, type Position } from "../../../convex/positions/positionTables";
import { LINE_NAMES } from "../../../convex/shared/lineNames";
import { PLAYER, recordedPositions } from "../../support/recorded/positions.payloads";

test("each formation draws the lines its label counts", () => {
  for (const [label, lines] of Object.entries(FORMATION_PLACES)) expect(lines.map((line) => line.length).join("-")).toBe(label);
});

test("positions rank in POSITIONS' order, and none ranks last", () => {
  expect(POSITIONS.toSorted((one, other) => positionRank(one) - positionRank(other))).toEqual([...POSITIONS]);
  expect(new Set(POSITIONS.map(positionRank)).size).toBe(POSITIONS.length);
  for (const position of [...POSITIONS, ...LINE_NAMES]) expect(positionRank(position)).toBeLessThan(positionRank(null));
});

test("S22.22 a classic league's positions rank back to front too", () => {
  expect(LINE_NAMES.toSorted((one, other) => positionRank(one) - positionRank(other))).toEqual([...LINE_NAMES]);
});

test("S22.22 a classic line that isn't one of our positions never passes as one", () => {
  expect(ourPositions(["GK", "CM", "ST"])).toEqual(["GK", "CM", "ST"]);
  for (const line of ["DEF", "AM", "FWD"] as const) expect(() => ourPositions(["CB", line])).toThrow(line);
  expect(() => cardOpensAt(["CB", "DEF"])).toThrow("DEF");
});

test("spec/06's two fixed rows: a 4-2-3-1's deepest two are CDM, a 4-3-3's three are CM", () => {
  expect(FORMATION_PLACES["4-2-3-1"][1]).toEqual(["CDM", "CDM"]);
  expect(FORMATION_PLACES["4-3-3"][1]).toEqual(["CM", "CM", "CM"]);
});

test("a back three is CB, wide in a back four is FB, in a back five WB, and no place is ever SS", () => {
  for (const [label, lines] of Object.entries(FORMATION_PLACES)) {
    const back = lines[0];
    if (back.length === 3) expect(back, label).toEqual(["CB", "CB", "CB"]);
    if (back.length === 4) expect([back[0], back[3]]).toEqual(["FB", "FB"]);
    if (back.length === 5) expect([back[0], back[4]]).toEqual(["WB", "WB"]);
    expect(lines.flat()).not.toContain("SS");
  }
});

/** Each formation's lines past the keeper: the back line, the midfield lines, the front line. */
function linesOf(lines: readonly (readonly Position[])[]) {
  return { back: lines[0], middle: lines.slice(1, -1), front: lines.at(-1)! };
}

test("by the rule, the front line is ST, but for a front three's wide men, W", () => {
  const fronts: Record<number, Position[]> = { 1: ["ST"], 2: ["ST", "ST"], 3: ["W", "ST", "W"] };
  for (const [label, lines] of Object.entries(FORMATION_PLACES)) {
    const { front } = linesOf(lines);
    expect(front, label).toEqual(fronts[front.length]);
  }
});

test("by the rule, midfield's deepest line is CDM for one or two men and CM for three, a lone man behind the forwards CAM, a higher three W CAM W, and a flat midfield WM wide, WB beside a back three, CM between", () => {
  for (const [label, lines] of Object.entries(FORMATION_PLACES)) {
    const { back, middle } = linesOf(lines);
    const [deepest, ...higher] = middle;
    if (deepest.length <= 2) expect(deepest, label).toEqual(deepest.map(() => "CDM"));
    if (deepest.length === 3) expect(deepest, label).toEqual(["CM", "CM", "CM"]);
    if (middle.at(-1)!.length === 1) expect(middle.at(-1), label).toEqual(["CAM"]);
    for (const three of higher.filter((line) => line.length === 3)) expect(three, label).toEqual(["W", "CAM", "W"]);
    const wide = back.length === 3 ? "WB" : label === "4-5-1" ? "W" : "WM"; // a 4-5-1's is the data's, below
    for (const flat of middle.filter((line) => line.length >= 4)) expect([flat[0], flat.at(-1)], label).toEqual([wide, wide]);
    for (const four of middle.filter((line) => line.length === 4)) expect(four.slice(1, -1), label).toEqual(["CM", "CM"]);
  }
});

// docs/positions.md: where the rule left a choice, the labels of the men who started there decided.
test.each<[string, Position[], string, number]>([
  ["a 4-5-1's midfield five", ["W", "CM", "CM", "CM", "W"], "4-5-1", 1],
  ["a 4-3-2-1's two behind the striker", ["CAM", "CAM"], "4-3-2-1", 2],
  ["a 4-2-2-2's two behind the strikers", ["CAM", "CAM"], "4-2-2-2", 2],
  ["a 3-5-2's midfield", ["WB", "CM", "CDM", "CM", "WB"], "3-5-2", 1],
  ["a 3-5-1-1's midfield", ["WB", "CM", "CDM", "CM", "WB"], "3-5-1-1", 1],
  ["a 4-1-4-1's midfield four", ["WM", "CM", "CM", "WM"], "4-1-4-1", 2],
  ["a 5-4-1's midfield four", ["WM", "CM", "CM", "WM"], "5-4-1", 1],
])("the data decided %s: %j", (_what, positions, formation, line) => {
  expect(FORMATION_PLACES[formation][line]).toEqual(positions);
});

test("S06.17: the formation names the spot: the two behind a 3-4-2-1's striker are AM, a 4-3-3's wide men W", () => {
  expect(FORMATION_PLACES["3-4-2-1"][2]).toEqual(["CAM", "CAM"]);
  expect(FORMATION_PLACES["4-3-3"][2]).toEqual(["W", "ST", "W"]);
});

test.each([
  ["the keeper", "4-2-3-1", 0, 0, "GK"],
  ["a 4-2-3-1's right back", "4-2-3-1", 1, 0, "FB"],
  ["a 4-2-3-1's number 10", "4-2-3-1", 3, 1, "CAM"],
  ["a 3-4-2-1's right wing-back", "3-4-2-1", 2, 0, "WB"],
  ["a 5-4-1's left midfielder", "5-4-1", 2, 3, "WM"],
  ["a formation the table does not know", "2-3-5", 1, 0, null],
  ["a second man in goal", "4-2-3-1", 0, 1, null],
  ["a place past the end of a line", "4-2-3-1", 2, 2, null],
  ["a line past the striker", "4-2-3-1", 5, 0, null],
] as const)("%s is %s", (_who, formation, line, place, position) => {
  expect(placePosition(formation, line, place)).toBe(position);
});

test.each([
  ["a sheet with no formation", false, null, { formation: null, line: 1, place: 0 }],
  ["a sheet with no line", false, null, { formation: "4-3-3", line: null, place: 0 }],
  ["a sheet with no place", false, null, { formation: "4-3-3", line: 1, place: null }],
  ["a formation the table does not know", true, null, { formation: "2-3-5", line: 1, place: 0 }],
  ["a 4-3-3's first midfielder", true, "CM", { formation: "4-3-3", line: 2, place: 0 }],
] as const)("a start at %s is drawn %s and placed at %s", (_what, drawn, position, start) => {
  expect(isDrawn(start)).toBe(drawn);
  expect(formationPosition(start)).toBe(position);
});

test("every starter on the recorded sheets is placed, and the 4-5-1's two wide men are W", () => {
  const placed = recordedPositions()
    .matches.flatMap(matchStarts)
    .map(({ playerCode, start }) => ({ playerCode, ...start, position: formationPosition(start) }));

  expect(placed.filter((slot) => slot.position === null)).toEqual([]);
  const fourFiveOne = placed.find((slot) => slot.playerCode === PLAYER.barnes && slot.formation === "4-5-1");
  expect(fourFiveOne).toMatchObject({ line: 2, place: 4, position: "W" });
});

// Every name Sportmonks has for a position, broad or detailed (spec/06 `S06.4`), and what it gives.
test.each<[string, Position[]]>([
  ["Goalkeeper", ["GK"]],
  ["Centre Back", ["CB"]],
  ["Left Back", ["FB"]],
  ["Right Back", ["FB"]],
  ["Defensive Midfield", ["CDM"]],
  ["Central Midfield", ["CM"]],
  ["Left Midfield", ["WM"]],
  ["Right Midfield", ["WM"]],
  ["Attacking Midfield", ["CAM"]],
  ["Left Wing", ["W"]],
  ["Right Wing", ["W"]],
  ["Secondary Striker", ["SS"]],
  ["Centre Forward", ["ST"]],
  ["Defender", ["CB", "FB"]],
  ["Midfielder", ["CDM", "CM", "WM", "CAM"]],
  ["Attacker", ["W", "SS", "ST"]],
])("the label %j gives %j", (label, positions) => {
  expect(labelPositions(label)).toEqual(positions);
});

test.each(["Libero", "Left", "", "toString", "Left Full Back", "Central Defender"])(
  "the label %j is not known, so gives no position",
  (label) => {
    expect(labelPositions(label)).toBeNull();
  },
);
