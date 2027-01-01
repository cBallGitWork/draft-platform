// A change of formation keeps as many of the eleven as it can, out of position before one is benched,
// and where someone has to go it is the weakest (spec/05 `S05.102`; Craig, 1 Jan 2027, after one
// benched Palmer for Saka, who had fewer points).

import { describe, expect, it } from "vitest";
import { isOutOfPosition, type Cell } from "../../../../convex/lineup/pitch";
import type { Position } from "../../../../convex/positions/positionTables";
import type { ReshapeRules } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { KEEPER_CELL, presetCells } from "../../../support/convex/lineup.harness";

const [RAYA, LEFT, MIDDLE, RIGHT, COVER, RICE, ODEGAARD, MERINO, DOKU, SAKA, PALMER, HAALAND] = Array.from({ length: 12 }, (_, index) => index + 1);
const POSITIONS: Record<number, Position[]> = {
  [RAYA]: ["GK"], [LEFT]: ["CB"], [MIDDLE]: ["CB"], [RIGHT]: ["CB"], [COVER]: ["CB"],
  [RICE]: ["CM"], [ODEGAARD]: ["CM"], [MERINO]: ["CM"],
  [DOKU]: ["W"], [SAKA]: ["W"], [PALMER]: ["CAM", "W"], [HAALAND]: ["ST"],
};
/** Everyone else has more than the four who want the three attacking slots. */
const POINTS: Record<number, number> = { [DOKU]: 120, [SAKA]: 90, [PALMER]: 130, [HAALAND]: 180 };
const PLENTY = 200;

const standing = (playerCode: number, area: Cell["area"], lane: Cell["lane"]) => ({ playerCode, area, lane });
/** Three at the back and four forwards; the 4-3-3 wants a fourth defender, so one of the eleven goes. */
const DRAFT = {
  starters: [
    { playerCode: RAYA, ...KEEPER_CELL },
    standing(LEFT, "defence", "leftCentre"), standing(MIDDLE, "defence", "centre"), standing(RIGHT, "defence", "rightCentre"),
    standing(RICE, "midfield", "leftCentre"), standing(ODEGAARD, "midfield", "centre"), standing(MERINO, "midfield", "rightCentre"),
    standing(DOKU, "midfield", "left"), standing(SAKA, "midfield", "right"), standing(PALMER, "attack", "leftCentre"), standing(HAALAND, "attack", "rightCentre"),
  ],
  bench: [COVER],
};
const rules = (changes: Partial<ReshapeRules> = {}): ReshapeRules => ({
  positionsOf: (playerCode) => POSITIONS[playerCode],
  seasonPointsOf: (playerCode) => POINTS[playerCode] ?? PLENTY,
  ...changes,
});
const onto433 = (given: ReshapeRules) => reshaped(DRAFT, presetCells("4-3-3"), given, () => []);

describe("S05.102 who a change of formation drops", () => {
  it("S05.102 to 4-3-3, Doku, Saka, Palmer and Haaland for three attacking slots: Saka, with the fewest points, never Palmer", () => {
    const after = onto433(rules());
    expect(after.starters).toHaveLength(11);
    expect(after.bench).toEqual([SAKA]);
  });

  it("S05.102 a man who is out goes before a fit one, whatever his points", () => {
    expect(onto433(rules({ isOut: (playerCode) => playerCode === HAALAND })).bench).toEqual([HAALAND]);
  });

  it("S05.102 a midfielder with the fewest points goes, and the forwards all stay", () => {
    const after = onto433(rules({ seasonPointsOf: (playerCode) => (playerCode === MERINO ? 1 : (POINTS[playerCode] ?? PLENTY)) }));
    expect(after.bench).toEqual([MERINO]);
  });

  it("S05.102 level on points, or with none to go by, it is the same man each time", () => {
    const level = onto433(rules({ seasonPointsOf: () => 50 }));
    expect(level.bench).toHaveLength(1);
    expect(onto433(rules({ seasonPointsOf: () => null }))).toEqual(level);
    expect(onto433(rules({ seasonPointsOf: undefined }))).toEqual(level);
  });
});

describe("S05.102 out of position before the bench", () => {
  /** Eleven in a 4-4-2, its second man up front an AM and ST: a 4-3-3 has room for one of them there. */
  const TWO_UP = presetCells("4-4-2").map((cell, index) => ({ playerCode: index + 1, ...cell }));
  const positionsOf = (playerCode: number): Position[] => {
    const { area, lane } = TWO_UP[playerCode - 1] ?? { area: "attackingMidfield", lane: "left" };
    if (area === "goalkeeper") return ["GK"];
    if (area === "defence") return ["CB", "FB"];
    if (area === "attack") return lane === "leftCentre" ? ["ST"] : ["CAM", "ST"];
    return area === "midfield" && (lane === "leftCentre" || lane === "rightCentre") ? ["CM"] : ["W"];
  };
  const BENCH_WINGER = 12;

  it("S05.102 keeps all eleven, never benching one for a man who plays the slot", () => {
    const after = reshaped({ starters: TWO_UP, bench: [BENCH_WINGER] }, presetCells("4-3-3"), { positionsOf }, () => []);
    expect(after.bench).toEqual([BENCH_WINGER]);
    // As few as can be are out of position: João Pedro, an AM and ST, in midfield.
    expect(after.starters.filter((starter) => isOutOfPosition(positionsOf(starter.playerCode), starter)).map(({ playerCode }) => playerCode)).toEqual([11]);
  });

  it("S06.20 a second man up front who is only a striker goes to the bench, and the winger there comes on", () => {
    const PLAIN_STRIKER = 11;
    const after = reshaped({ starters: TWO_UP, bench: [BENCH_WINGER] }, presetCells("4-3-3"), { positionsOf: (playerCode) => (playerCode === PLAIN_STRIKER ? ["ST"] : positionsOf(playerCode)) }, () => []);
    expect(after.bench).toEqual([PLAIN_STRIKER]);
    expect(after.starters.map(({ playerCode }) => playerCode)).toContain(BENCH_WINGER);
  });

  it("S06.26 to a 5-4-1, Evanilson goes to the bench with a slot left empty, never out to wide midfield", () => {
    const EVANILSON = 11;
    const upFront = (playerCode: number): Position[] => (playerCode === EVANILSON ? ["ST"] : positionsOf(playerCode));
    const after = reshaped({ starters: TWO_UP, bench: [] }, presetCells("5-4-1"), { positionsOf: upFront, seasonPointsOf: (playerCode) => (playerCode === EVANILSON ? 0 : PLENTY) }, () => []);
    expect(after.bench).toEqual([EVANILSON]);
    expect(after.starters).toHaveLength(10);
    expect(after.vacated).toHaveLength(1);
  });

  it("S05.103 fills an empty slot with a bench man who plays it before one who doesn't, though he is lower", () => {
    const holed = { starters: TWO_UP.slice(0, -1), bench: [20, 21] };
    const withBench = (playerCode: number): Position[] => (playerCode === 20 ? ["CB"] : playerCode === 21 ? ["ST"] : positionsOf(playerCode));
    expect(reshaped(holed, presetCells("4-4-2"), { positionsOf: withBench }, () => []).bench).toEqual([20]);
  });
});
