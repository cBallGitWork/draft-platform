import { describe, expect, test } from "vitest";
import { withGapsNobodyFills } from "../../../convex/lineup/emptySlots";
import { lineupProblems, type Lineup, type PlayerPositions, type RulesInMode } from "../../../convex/lineup/lineup";
import type { Line } from "../../../convex/shared/lineNames";
import { LINE_OF_AREA, type Area } from "../../../convex/lineup/pitch";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { fourFourTwo, KEEPER, startersPositions, STRIKER } from "../../support/convex/autoSubs.harness";
import { FIRST_SUB, openLimits, withPositions } from "../../support/convex/lineup.harness";

// A slot nobody can fill (spec/05 `S05.49`): set aside, so a save with it goes through; refused
// while a man on the bench could fill it.

const IN_GOAL = openLimits({ goalkeeper: { minimum: 1, maximum: 1 } });
/** The 4-4-2 without `gone`, its bench as given. */
const without = (gone: number, bench: number[]): Lineup => ({ starters: fourFourTwo.starters.filter(({ playerCode }) => playerCode !== gone), bench });
const judged = (lineup: Lineup, positions: PlayerPositions, rules: RulesInMode) => withGapsNobodyFills(lineupProblems(lineup, positions, rules), lineup, positions, rules);
/** Each bench man plays these positions. */
const benchPlaying = (positions: readonly ("GK" | "CM" | "ST")[]) =>
  positions.reduce<PlayerPositions>((held, position, index) => withPositions(held, FIRST_SUB + index, [position]), startersPositions);

describe("an empty slot", () => {
  test("S05.49 stands when nobody on the bench plays it", () => {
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

  test("S05.49 is refused with a keeper on the bench", () => {
    expect(judged(without(KEEPER, [FIRST_SUB]), new Map(), classic("GK")).map(({ kind }) => kind)).toEqual(["wrongStarterCount", "lineBelowMinimum"]);
  });
});
