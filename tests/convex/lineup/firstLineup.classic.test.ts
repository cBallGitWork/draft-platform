import { describe, expect, test } from "vitest";
import { firstLineup, type FirstLineupRules } from "../../../convex/lineup/firstLineup";
import { saveProblems } from "../../../convex/lineup/emptySlots";
import { lineupProblems, type LineupMode } from "../../../convex/lineup/lineup";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { lineOfPosition } from "../../../convex/positions/lines";
import type { Position } from "../../../convex/positions/positionTables";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { LINE_NAMES, type Line } from "../../../convex/shared/lineNames";
import { openLimits, pickedInOrder } from "../../support/convex/lineup.harness";
import { seededRandom } from "../../support/seededDraw";

// A classic league's first lineup (spec/22, The lineup): any eleven inside the line limits stands
// (`S22.8`), and a player with no line stays on the bench (`S22.21`).

/** The league's presets in spec/05's order, under limits that refuse nothing. */
const RULES: FirstLineupRules = { ...openLimits(), presets: FIRST_PRESETS };
/** A league with no preset to fall back on: only the 4-4-2's own rule is in play. */
const NO_FALLBACK: FirstLineupRules = { ...openLimits(), presets: [] };

/** A classic league's mode under the first line limits, with each player's line. */
const classicMode = (...lines: [number, Line | null][]): LineupMode => ({ classic: true, lines: new Map(lines), lineLimits: lineLimitsOf({}) });

/** Each player's line, the line of his first position (lines.ts `lineOfPosition`). */
const linesOf = (positions: ReadonlyMap<number, Position[]>) => classicMode(...[...positions].map(([code, held]) => [code, lineOfPosition(held[0])] as [number, Line]));

/** Whether some eleven of these lines sits inside every limit, counted line by line. */
const canFieldEleven = (lines: readonly Line[], limits: ReturnType<typeof lineLimitsOf>) => {
  const counts = LINE_NAMES.map((line) => ({ line, held: lines.filter((each) => each === line).length }));
  const ways = (from: number, left: number): boolean => {
    if (from === counts.length) return left === 0;
    const { line, held } = counts[from];
    for (let taken = limits[line].minimum; taken <= Math.min(limits[line].maximum, held, left); taken++) if (ways(from + 1, left - taken)) return true;
    return false;
  };
  return ways(0, 11);
};

describe("a classic league's first eleven", () => {
  test("S22.9, S22.8 in a classic league, inside its line limits: wing backs on both flanks of a back four would make six DEF, so one sits out, presets or none", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["CB"]], [3, ["CB"]], [4, ["FB"]], [5, ["FB"]], [6, ["WB"]], [7, ["WB"]], [8, ["CM"]], [9, ["CM"]], [10, ["ST"]], [11, ["ST"]], [12, ["CM"]], [13, ["CM"]], [14, ["CAM"]],
    );
    const mode = classicMode(
      [1, "GK"], [2, "DEF"], [3, "DEF"], [4, "DEF"], [5, "DEF"], [6, "DEF"], [7, "DEF"], [8, "CM"], [9, "CM"], [10, "FWD"], [11, "FWD"], [12, "CM"], [13, "CM"], [14, "AM"],
    );
    expect(lineupProblems(firstLineup(order, positions, { ...NO_FALLBACK, mode }), positions, { ...NO_FALLBACK, mode })).toEqual([]);
    expect(lineupProblems(firstLineup(order, positions, { ...RULES, mode }), positions, { ...RULES, mode })).toEqual([]);
  });

  test("S22.21 in a classic league, a player with a position but no line is benched, his line read as none, as lineupPlayersIn gives it", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["FB"]], [3, ["CB"]], [4, ["CB"]], [5, ["FB"]], [6, ["WM"]], [7, ["CM"]], [8, ["CM"]], [9, ["WM"]], [10, ["ST"]], [11, ["ST"]], [12, ["ST"]],
    );
    const mode = classicMode([1, "GK"], [2, "DEF"], [3, "DEF"], [4, "DEF"], [5, "DEF"], [6, "CM"], [7, "CM"], [8, "CM"], [9, "CM"], [10, "FWD"], [11, null], [12, "FWD"]);
    const first = firstLineup(order, positions, { ...RULES, mode });
    expect(first.bench).toEqual([11]);
    expect(lineupProblems(first, positions, { ...RULES, mode })).toEqual([]);
  });

  test("S22.21, S05.49 a squad with only ten men with lines leaves a slot empty rather than start the man with none", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["FB"]], [3, ["CB"]], [4, ["CB"]], [5, ["FB"]], [6, ["WM"]], [7, ["CM"]], [8, ["CM"]], [9, ["WM"]], [10, ["ST"]], [11, ["ST"]],
    );
    const mode = classicMode([1, "GK"], [2, "DEF"], [3, "DEF"], [4, "DEF"], [5, "DEF"], [6, "CM"], [7, "CM"], [8, "CM"], [9, "CM"], [10, "FWD"], [11, null]);
    const first = firstLineup(order, positions, { ...RULES, mode });
    expect(first.bench).toEqual([11]);
    expect(lineupProblems(first, positions, { ...RULES, mode })).toEqual([{ kind: "wrongStarterCount", starterCount: 10 }]);
  });

  test("S22.8, S05.49 a squad no formation fits still starts eleven inside the line limits: Ann's three wingers all start", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["GK"]], [3, ["CB"]], [4, ["CB"]], [5, ["FB"]], [6, ["FB"]], [7, ["CB"]], [8, ["CM"]], [9, ["W"]], [10, ["W"]], [11, ["W"]], [12, ["ST"]], [13, ["ST"]], [14, ["ST"]],
    );
    const rules = { ...RULES, mode: linesOf(positions) };
    const first = firstLineup(order, positions, rules);
    expect(lineupProblems(first, positions, rules)).toEqual([]);
    expect(first.starters.map(({ playerCode }) => playerCode)).toEqual(expect.arrayContaining([9, 10, 11]));
  });

  test("S22.8, S05.49 no squad that can field eleven inside the line limits is set out short", () => {
    const drawn: Position[][] = [["GK"], ["CB"], ["FB"], ["WB"], ["CDM"], ["CM"], ["WM"], ["CAM"], ["W"], ["SS"], ["ST"]];
    for (let seed = 1; seed <= 300; seed++) {
      const random = seededRandom(seed);
      const players = Array.from({ length: random.between(11, 18) }, (_, index) => [index + 1, random.oneOf(drawn)] as [number, Position[]]);
      const { order, positions } = pickedInOrder(...players);
      if (!canFieldEleven(players.map(([, held]) => lineOfPosition(held[0])), lineLimitsOf({}))) continue;
      const rules = { ...RULES, mode: linesOf(positions) };
      expect(lineupProblems(firstLineup(order, positions, rules), positions, rules), `seed ${seed}`).toEqual([]);
    }
  });
});

// A classic squad that can't field eleven inside the line limits (#4795): the most men the limits
// allow start, no line over its maximum, and only empty slots stand against it (`S05.49`).

/** Players coded from 1 in pick order, `count` of each position in turn. */
const draftedInTurn = (...groups: [Position, number][]) =>
  pickedInOrder(...groups.flatMap(([position, count]) => Array.from({ length: count }, () => position)).map((position, index) => [index + 1, [position]] as [number, Position[]]));

/** The most of these lines that can start with no line over its maximum and no more men short of
 *  the minimums than slots left empty, counted line by line. */
const mostThatStart = (lines: readonly Line[], limits: ReturnType<typeof lineLimitsOf>) => {
  const held = LINE_NAMES.map((line) => lines.filter((each) => each === line).length);
  let best = 0;
  const tried = (from: number, taken: number[]) => {
    if (from === LINE_NAMES.length) {
      const starting = taken.reduce((sum, each) => sum + each, 0);
      const short = LINE_NAMES.reduce((sum, line, index) => sum + Math.max(0, limits[line].minimum - taken[index]), 0);
      if (starting <= 11 && short <= 11 - starting) best = Math.max(best, starting);
      return;
    }
    for (let count = 0; count <= Math.min(held[from], limits[LINE_NAMES[from]].maximum); count++) tried(from + 1, [...taken, count]);
  };
  tried(0, []);
  return best;
};

/** How many start in each line. */
const startersByLine = (first: ReturnType<typeof firstLineup>, mode: LineupMode) =>
  new Map(LINE_NAMES.map((line) => [line, first.starters.filter(({ playerCode }) => mode.classic && mode.lines.get(playerCode) === line).length]));

describe("a classic squad that can't field eleven", () => {
  test("S22.8, S22.9, S05.49 a squad with no FWD, its attacking midfielders able to play up front, starts ten with only the FWD short, and saves as it is", () => {
    const { order, positions } = draftedInTurn(["GK", 1], ["CB", 5], ["CM", 3], ["CAM", 3], ["GK", 1], ["CM", 1]);
    const rules = { ...NO_FALLBACK, mode: linesOf(positions) };
    const first = firstLineup(order, positions, rules);
    expect(first.starters).toHaveLength(10);
    expect(lineupProblems(first, positions, rules)).toEqual([
      { kind: "wrongStarterCount", starterCount: 10 },
      { kind: "lineBelowMinimum", line: "FWD", starterCount: 0, minimum: 1 },
    ]);
    expect(saveProblems(first, positions, rules, [])).toEqual([]);
  });

  test("S22.8, S22.9, S05.49 a squad with no CM starts ten, every man who could start among them", () => {
    const { order, positions } = draftedInTurn(["GK", 2], ["CB", 5], ["CAM", 5], ["ST", 3]);
    const rules = { ...NO_FALLBACK, mode: linesOf(positions) };
    const first = firstLineup(order, positions, rules);
    expect(first.starters).toHaveLength(10);
    expect(saveProblems(first, positions, rules, [])).toEqual([]);
  });

  test("S22.8, S22.9, S05.49 a squad with two defenders starts ten, and so does one with no keeper", () => {
    for (const { order, positions } of [draftedInTurn(["GK", 2], ["CB", 2], ["CM", 1], ["CAM", 4], ["ST", 5]), draftedInTurn(["CB", 5], ["CM", 5], ["CAM", 4], ["ST", 3])]) {
      const rules = { ...NO_FALLBACK, mode: linesOf(positions) };
      const first = firstLineup(order, positions, rules);
      expect(first.starters).toHaveLength(10);
      expect(saveProblems(first, positions, rules, [])).toEqual([]);
    }
  });

  test("S22.9, S05.49 a squad with seven defenders and no FWD starts ten, five of them defenders, and saves unchanged", () => {
    const { order, positions } = draftedInTurn(["GK", 2], ["CB", 4], ["WB", 3], ["CM", 3], ["CAM", 2]);
    const rules = { ...RULES, mode: linesOf(positions) };
    const first = firstLineup(order, positions, rules);
    expect(first.starters).toHaveLength(10);
    expect(startersByLine(first, rules.mode).get("DEF")).toBe(5);
    expect(saveProblems(first, positions, rules, [])).toEqual([]);
  });

  test("S22.8, S22.9, S05.49 every squad that can't field eleven starts the most the line limits allow, no line over its maximum", () => {
    const drawn: Position[][] = [["GK"], ["CB"], ["FB"], ["WB"], ["CDM"], ["CM"], ["WM"], ["CAM"], ["W"], ["SS"], ["ST"]];
    const limits = lineLimitsOf({});
    let short = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const random = seededRandom(seed);
      const players = Array.from({ length: random.between(11, 18) }, (_, index) => [index + 1, random.oneOf(drawn)] as [number, Position[]]);
      const lines = players.map(([, held]) => lineOfPosition(held[0]));
      if (canFieldEleven(lines, limits)) continue;
      short++;
      const { order, positions } = pickedInOrder(...players);
      const rules = { ...RULES, mode: linesOf(positions) };
      const first = firstLineup(order, positions, rules);
      expect(first.starters, `seed ${seed}`).toHaveLength(mostThatStart(lines, limits));
      for (const [line, count] of startersByLine(first, rules.mode)) expect(count, `seed ${seed} ${line}`).toBeLessThanOrEqual(limits[line].maximum);
      expect(saveProblems(first, positions, rules, []), `seed ${seed}`).toEqual([]);
    }
    expect(short).toBeGreaterThan(0);
  });
});
