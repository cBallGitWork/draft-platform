// The one count of a lineup against the league's limits (#3066): the save's problems and the
// Tactics screen's swaps read limitsBreached, areas and classic lines alike, so they never differ.

import { describe, expect, test } from "vitest";
import { lineupProblems, type Placement } from "../../../convex/lineup/lineup";
import { LANES, type Area, type Cell } from "../../../convex/lineup/pitch";
import { limitsBreached } from "../../../convex/lineup/pitchLimits";
import { LINE_NAMES, type Line } from "../../../convex/shared/lineNames";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { canSwap } from "../../../src/myTeam/tactics/swaps";
import { KEEPER_CELL, openLimits } from "../../support/convex/lineup.harness";

const DEFENCE = { minimum: 2, maximum: 4 };
const RULES = openLimits({ defence: DEFENCE, goalkeeper: { minimum: 1, maximum: 1 } });
const BENCH_BACK = 99;

/** A keeper and `backs` centre-backs across the back, codes 2 on, and a centre-back on the bench. */
function withBacks(backs: number) {
  const starters: (Placement & Cell)[] = [
    { playerCode: 1, ...KEEPER_CELL },
    ...LANES.slice(0, backs).map((lane, index) => ({ playerCode: index + 2, area: "defence" as const, lane })),
  ];
  const positions = new Map(starters.map(({ playerCode, area }) => [playerCode, [area === "defence" ? "CB" : "GK"] as const]));
  positions.set(BENCH_BACK, ["CB"]);
  return { lineup: { starters, bench: [BENCH_BACK] }, positions };
}

const limitKinds = new Set(["aboveMaximum", "belowMinimum", "lineAboveMaximum", "lineBelowMinimum"]);

describe("one count of the limits", () => {
  test.each([0, 1, 2, 3, 4, 5])("S03.10 %i in defence: the shared count and the save's problems agree, and a swap is still offered", (backs) => {
    const { lineup, positions } = withBacks(backs);
    const { above, below, starterCount } = limitsBreached(new Map<Area, number>([["goalkeeper", 1], ["defence", backs]]), RULES.areaLimits).defence;
    const problems = lineupProblems(lineup, positions, RULES).filter(({ kind }) => limitKinds.has(kind));

    expect(starterCount).toBe(backs);
    expect(problems).toEqual([
      ...(above > 0 ? [{ kind: "aboveMaximum", area: "defence", starterCount: backs, maximum: DEFENCE.maximum }] : []),
      ...(below > 0 ? [{ kind: "belowMinimum", area: "defence", starterCount: backs, minimum: DEFENCE.minimum }] : []),
    ]);
    // A swap leaves the counts as they were, so even a broken lineup is fixed one swap at a time.
    if (backs > 0) expect(canSwap(lineup, 2, BENCH_BACK, { ...RULES, positionsOf: (code) => positions.get(code) ?? [] })).toBe(true);
  });

  test.each([0, 1, 2, 3, 4])("S22.9 %i up front in a classic league: the shared count and the save's problems agree", (forwards) => {
    const lineLimits = lineLimitsOf({});
    const starters: Placement[] = Array.from({ length: forwards }, (_, index) => ({ playerCode: index + 1, area: "attack", lane: "centre" }));
    const lines = new Map<number, Line | null>(starters.map(({ playerCode }) => [playerCode, "FWD"]));
    const breached = limitsBreached(new Map<Line, number>([["FWD", forwards]]), lineLimits);
    const problems = lineupProblems({ starters, bench: [] }, new Map(), { ...openLimits(), mode: { classic: true, lines, lineLimits } })
      .filter(({ kind }) => limitKinds.has(kind));

    const expected = LINE_NAMES.flatMap((line) => {
      const { starterCount, above, below } = breached[line];
      const { minimum, maximum } = lineLimits[line];
      return [
        ...(above > 0 ? [{ kind: "lineAboveMaximum", line, starterCount, maximum }] : []),
        ...(below > 0 ? [{ kind: "lineBelowMinimum", line, starterCount, minimum }] : []),
      ];
    });
    expect(problems).toEqual(expected);
  });
});
