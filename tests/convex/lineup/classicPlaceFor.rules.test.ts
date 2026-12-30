import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { classicPlaceFor } from "../../../convex/lineup/draftPickLineup";
import { leavesRoomForMinimums } from "../../../convex/lineup/firstLineup";
import { STARTER_COUNT, type ClassicLineup } from "../../../convex/lineup/lineup";
import { ALL_CELLS } from "../../../convex/lineup/pitch";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { LINE_NAMES, type Line } from "../../../convex/shared/lineNames";
import { RULE_RUNS } from "../../support/ruleRuns";

// Rule tests on random classic squads (spec/22 `S22.8`, `S22.9`; #4585): picks after a lineup saved
// mid-draft, each started or benched by classicPlaceFor, never end on eleven with a line below its
// minimum when the saved lineup left room for every minimum.

const lineLimits = lineLimitsOf({});
const lineArb = fc.constantFrom<Line | null>(...LINE_NAMES, null);

const countsOf = (codes: readonly number[], lines: ReadonlyMap<number, Line>) => {
  const counts = new Map<Line, number>();
  for (const code of codes) {
    const line = lines.get(code);
    if (line !== undefined) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return counts;
};

describe("classic picks after a mid-draft save, on random squads (S22.8, S22.9)", () => {
  test("S22.9 the eleven they end on keeps every line inside its limits, and short of eleven room is kept for each minimum", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...LINE_NAMES), { maxLength: STARTER_COUNT - 1 }), fc.array(lineArb, { maxLength: 25 }), (saved, picks) => {
        const lines = new Map<number, Line>();
        saved.forEach((line, index) => lines.set(index + 1, line));
        picks.forEach((line, index) => line !== null && lines.set(100 + index, line));
        const savedCounts = countsOf([...lines.keys()].filter((code) => code < 100), lines);
        fc.pre(LINE_NAMES.every((line) => (savedCounts.get(line) ?? 0) <= lineLimits[line].maximum));
        fc.pre(leavesRoomForMinimums(savedCounts, STARTER_COUNT - saved.length, lineLimits));

        const mode: ClassicLineup = { lines, lineLimits };
        const starters = saved.map((_, index) => ({ playerCode: index + 1, ...ALL_CELLS[index] }));
        picks.forEach((_, index) => {
          const cell = classicPlaceFor(100 + index, starters, mode, () => null);
          if (cell !== null) starters.push({ playerCode: 100 + index, ...cell });
        });

        const counts = countsOf(starters.map(({ playerCode }) => playerCode), lines);
        expect(starters.length).toBeLessThanOrEqual(STARTER_COUNT);
        for (const line of LINE_NAMES) expect(counts.get(line) ?? 0).toBeLessThanOrEqual(lineLimits[line].maximum);
        expect(leavesRoomForMinimums(counts, STARTER_COUNT - starters.length, lineLimits)).toBe(true);
        if (starters.length === STARTER_COUNT) for (const line of LINE_NAMES) expect(counts.get(line) ?? 0).toBeGreaterThanOrEqual(lineLimits[line].minimum);
      }),
      RULE_RUNS,
    );
  });
});
