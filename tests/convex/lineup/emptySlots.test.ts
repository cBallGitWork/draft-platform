import { describe, expect, test } from "vitest";
import { emptySlotsAfterPick, gapFillable, gapsSaved, saveProblems } from "../../../convex/lineup/emptySlots";
import type { Position } from "../../../convex/positions/positionTables";
import type { Lineup, PlayerPositions, RulesInMode } from "../../../convex/lineup/lineup";
import type { Line } from "../../../convex/shared/lineNames";
import { heldCell, LINE_OF_AREA, sameCell, type Area } from "../../../convex/lineup/pitch";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { fourFourTwo, KEEPER, startersPositions, STRIKER } from "../../support/convex/autoSubs.harness";
import { filledLineup, FIRST_SUB, openLimits, presetNamed, withPositions } from "../../support/convex/lineup.harness";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";

// A slot nobody can fill (spec/05 `S05.49`): set aside, so a save with it goes through; refused
// while a man on the bench could fill it.

const IN_GOAL = openLimits({ goalkeeper: { minimum: 1, maximum: 1 } });
/** The 4-4-2 without `gone`, its bench as given. */
const without = (gone: number, bench: number[]): Lineup => ({ starters: fourFourTwo.starters.filter(({ playerCode }) => playerCode !== gone), bench });
const judged = (lineup: Lineup, positions: PlayerPositions, rules: RulesInMode) => saveProblems(lineup, positions, rules, FIRST_PRESETS);
/** Each bench man plays these positions. */
const benchPlaying = (positions: readonly ("GK" | "CM" | "ST")[]) =>
  positions.reduce<PlayerPositions>((held, position, index) => withPositions(held, FIRST_SUB + index, [position]), startersPositions);

describe("an empty slot", () => {
  test("S05.49 stands when no sub plays it", () => {
    expect(judged(without(KEEPER, [FIRST_SUB, FIRST_SUB + 1]), benchPlaying(["CM", "ST"]), IN_GOAL)).toEqual([]);
  });

  test("S05.49 is refused when a spare keeper could fill it", () => {
    const kinds = judged(without(KEEPER, [FIRST_SUB, FIRST_SUB + 1]), benchPlaying(["CM", "GK"]), IN_GOAL).map(({ kind }) => kind);
    expect(kinds).toEqual(["wrongStarterCount", "belowMinimum"]);
  });

  test("S05.49 is refused when the man left out can go back in", () => {
    expect(judged(without(STRIKER, [STRIKER]), startersPositions, IN_GOAL).map(({ kind }) => kind)).toEqual(["wrongStarterCount"]);
  });

  test("S05.49 stands when the only man who plays it would take an area past its most", () => {
    // A striker on the bench, with attack at its most with the one striker left.
    const full = openLimits({ goalkeeper: { minimum: 1, maximum: 1 }, attack: { minimum: 0, maximum: 1 } });
    expect(judged(without(STRIKER, [FIRST_SUB]), benchPlaying(["ST"]), full)).toEqual([]);
  });
});

describe("in a classic league", () => {
  /** Each 4-4-2 starter on his area's line, and the bench man on `bench`'s. */
  const classic = (bench: Line | null): RulesInMode => ({
    ...openLimits(),
    mode: {
      classic: true,
      lines: new Map([...fourFourTwo.starters.map(({ playerCode, area }): [number, Line] => [playerCode, LINE_OF_AREA[area as Area]]), [FIRST_SUB, bench]]),
      lineLimits: lineLimitsOf({}),
    },
  });

  test.each<[Line | null]>([["FWD"], [null]])("S05.49 a keeper's slot stands with a bench man on %s", (line) => {
    expect(judged(without(KEEPER, [FIRST_SUB]), new Map(), classic(line))).toEqual([]);
  });

  test("S05.49 is refused with a keeper among the subs", () => {
    expect(judged(without(KEEPER, [FIRST_SUB]), new Map(), classic("GK")).map(({ kind }) => kind)).toEqual(["wrongStarterCount", "lineBelowMinimum"]);
  });
});

// The third playtest's squad (#5050): a 4-3-3 with its central midfield slot empty, two central
// midfielders either side of it, and nobody on the bench who plays CM, but a CAM who fits a shape
// the ten stand in with a slot in attacking midfield.
describe("a slot the lineup names empty", () => {
  const { lineup: fourThreeThree, positions: fourThreeThreePositions } = filledLineup(presetNamed("4-3-3"));
  const CENTRAL = { area: "midfield", lane: "centre" } as const;
  const gap = fourThreeThree.starters.find((starter) => sameCell(starter, CENTRAL))!.playerCode;
  const benchOf = (positions: readonly Position[]) => positions.map((_, index) => FIRST_SUB + index);
  /** The ten with the bench playing `benchPositions`, wingers playing W. */
  const tenWith = (benchPositions: readonly Position[]) => {
    const positions = benchPositions.reduce<PlayerPositions>((held, position, index) => withPositions(held, FIRST_SUB + index, [position]), fourThreeThreePositions);
    const wingers = fourThreeThree.starters.filter(({ area }) => area === "attackingMidfield");
    return {
      lineup: { starters: fourThreeThree.starters.filter(({ playerCode }) => playerCode !== gap), bench: benchOf(benchPositions) },
      positions: wingers.reduce((held, { playerCode }) => withPositions(held, playerCode, ["W"]), positions),
    };
  };
  const NO_CM: Position[] = ["W", "ST", "CAM", "GK", "CB", "FB"];

  test("S05.94 stands when nobody on the bench plays it, though one fits another formation's slot", () => {
    const { lineup, positions } = tenWith(NO_CM);
    expect(saveProblems(lineup, positions, IN_GOAL, FIRST_PRESETS, [CENTRAL])).toEqual([]);
    expect(gapFillable(lineup, positions, IN_GOAL, FIRST_PRESETS, [CENTRAL])).toBe(false);
  });

  test("S05.94 is refused with a CM on the bench, who plays it", () => {
    const { lineup, positions } = tenWith(["CM", ...NO_CM.slice(1)]);
    expect(saveProblems(lineup, positions, IN_GOAL, FIRST_PRESETS, [CENTRAL]).map(({ kind }) => kind)).toEqual(["wrongStarterCount"]);
  });

  test("S05.94 unnamed, a bench man who fits any formation's empty slot the ten stand in still counts", () => {
    const { lineup, positions } = tenWith(NO_CM);
    expect(saveProblems(lineup, positions, IN_GOAL, FIRST_PRESETS).map(({ kind }) => kind)).toEqual(["wrongStarterCount"]);
  });
});

describe("the empty slots a save keeps that nobody sent", () => {
  const CELLS = fourFourTwo.starters.map(heldCell);
  const MIDFIELD_SLOT = CELLS.find(({ area }) => area === "midfield")!;
  const TEN = CELLS.filter((cell) => !sameCell(cell, MIDFIELD_SLOT));
  const kept = (cells: typeof CELLS, { classic = false, presets = FIRST_PRESETS } = {}) => gapsSaved(cells, [], [], [], { presets, classic, lawful: () => true });

  test("S05.94 a 4-4-2's empty midfield slot is kept", () => {
    expect(kept(TEN)).toEqual([{ playerCode: -1, ...MIDFIELD_SLOT }]);
  });

  test("S05.94 a full eleven, a side in none of the league's formations and a classic league's keep none", () => {
    expect(kept(CELLS)).toEqual([]);
    expect(kept(TEN, { presets: [] })).toEqual([]);
    expect(kept(TEN, { classic: true })).toEqual([]);
  });
});

describe("a classic league's empty slots after a draft pick", () => {
  const GOAL_EMPTY = { ...fourFourTwo.starters.find(({ playerCode }) => playerCode === KEEPER)!, playerCode: -1 };
  const NINE = fourFourTwo.starters.filter(({ playerCode }) => playerCode !== KEEPER && playerCode !== STRIKER);
  const HIS = fourFourTwo.starters.find(({ playerCode }) => playerCode === STRIKER)!;
  const left = (starters: Lineup["starters"]) => emptySlotsAfterPick([...NINE, HIS, GOAL_EMPTY], starters, FIRST_PRESETS.map(({ cells }) => cells), true);

  test("S05.94 the slot held empty stays when a pick is undone, whose own place isn't kept, and goes once a pick takes it", () => {
    expect(left(NINE)).toEqual([{ playerCode: -1, ...heldCell(GOAL_EMPTY) }]);
    expect(left([...NINE, HIS, { ...GOAL_EMPTY, playerCode: FIRST_SUB }])).toEqual([]);
  });
});
