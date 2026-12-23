import { describe, expect, test } from "vitest";
import { balanceLab, cellOfStart, roleStats, slotOfStart, startersWithNoPosition, type PastStart } from "../../../convex/balanceLab/balanceLab";
import { NO_POSITION_NAMED } from "../../../convex/balanceLab/balanceLabLimits";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { cellKey } from "../../../convex/lineup/pitch";
import { FORMATION_PLACES } from "../../../convex/positions/positionTables";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { KEEPER, placesIn, STRIKER, UNDRAWN, type StartPlace } from "../../support/convex/pastStarts.harness";
import { EXAMPLE_SET, shotStopper } from "../../support/convex/scoring.example";

// The rule balance lab (spec/14; #843): each role's average a start over its slot's real past
// starts against the slot's target, "not tested" where no past season has a stat it scores.

type RoleScoring = NonNullable<ScoringSet["roles"]>[number];
const side = (bars: number[], ...parts: [string, number][]) => ({ bars, parts: parts.map(([stat, weight]) => ({ stat, weight })) });
/** A number 10 on through balls, which Sportmonks sends, and open-play key passes, which it never does. */
const numberTen: RoleScoring = { role: "numberTen", bonus: side([2, 4, 6], ["accurate_through_ball", 1], ["att_assist_openplay", 1]), cost: side([1, 2, 3], ["goals_scored", 1]) };
const setWith = (...roles: RoleScoring[]): ScoringSet => ({ ...EXAMPLE_SET, roles });

const start = (at: StartPlace | undefined, stats: Record<string, number>, season = 2024): PastStart => ({ season, player: 1, fixture: 1, kickoff: 1, club: 1, ...(at && { at }), stats });
const KEEPERS = [start(KEEPER, { saves: 2, goals_conceded: 0 }), start(KEEPER, { saves: 4, goals_conceded: 3 }, 2025), start(KEEPER, { saves: 6, goals_conceded: 1 })];
const TEN_PLACE = placesIn("4-2-3-1").find(({ line, place }) => line === 3 && place === 1)!;

describe("roles on the past seasons", () => {
  test("each start counts in its slot, and a role's average is its points a start against the slot's target", () => {
    // Bars at 2, 4, 6: +1, +2 −1, +3 → 5 over 3 starts.
    const report = balanceLab(setWith(shotStopper([2, 4, 6])), [...KEEPERS, start(STRIKER, { saves: 9, goals_conceded: 0 })]);
    expect(report.roles).toEqual([{ role: "shotStopper", slot: "GK", target: 0.9, starts: 3, average: 1.67, offTarget: true }]);
    expect(report).toMatchObject({ seasons: [2024, 2025], starts: 4, startsSkipped: 0 });
  });

  test("a draft that raises a role's bars moves its average onto the target", () => {
    // Bars at 4, 6, 8: 0, +1 −1, +2 → 2 over 3 starts.
    const [role] = balanceLab(setWith(shotStopper([4, 6, 8])), KEEPERS).roles;
    expect(role).toMatchObject({ average: 0.67, offTarget: false });
  });

  test("S14.13 a role scoring a stat no past season was sent is not tested, naming the stats", () => {
    const report = balanceLab(setWith(numberTen), [start(TEN_PLACE, { goals_scored: 1 })]);
    expect(report.roles).toEqual([{ role: "numberTen", slot: "CAM", target: 0.6, missing: ["accurate_through_ball", "att_assist_openplay"] }]);
    // With no season held, only the one Sportmonks never sends is known to be missing.
    expect(balanceLab(setWith(numberTen), []).roles).toMatchObject([{ missing: ["att_assist_openplay"] }]);
  });

  // `S14.42`.
  test("S20.40 a season Sportmonks sent none of a stat for is left out of that role's average, and within one it did a stat left out is 0", () => {
    const starts = [start(KEEPER, { saves: 6 }, 2021), start(KEEPER, { goals_conceded: 0, saves: 2 }), start(KEEPER, { goals_conceded: 0 })];
    // 2021 has no goals conceded; 2024's two starts, bars at 2, 4, 6: +1 and 0.
    expect(balanceLab(setWith(shotStopper([2, 4, 6])), starts).roles[0]).toMatchObject({ starts: 2, average: 0.5 });
  });

  test("an own stat counts as the stats it adds up", () => {
    const set: ScoringSet = {
      ...setWith({ role: "shotStopper", bonus: side([1, 2, 3], ["league:stops", 1]), cost: side([1, 2, 3], ["red_cards", 1]) }),
      ownStats: [{ stat: "league:stops", name: "Stops", shortCode: "STP", parts: [{ stat: "saves", weight: 1 }, { stat: "penalties_saved", weight: 2 }] }],
    };
    expect(roleStats(set, "shotStopper")).toEqual(["penalties_saved", "red_cards", "saves"]);
    const [role] = balanceLab(set, [start(KEEPER, { saves: 1, penalties_saved: 1, red_cards: 0 })]).roles;
    expect(role).toMatchObject({ starts: 1, average: 3 });
  });

  test("S14.8 a start with no place, or in a formation the table doesn't draw, is skipped and counted", () => {
    const report = balanceLab(setWith(shotStopper([2, 4, 6])), [start(undefined, { saves: 2 }), start(UNDRAWN, { saves: 2, goals_conceded: 0 }), KEEPERS[0]]);
    expect(report).toMatchObject({ starts: 1, startsSkipped: 2 });
    expect(report.roles[0]).toMatchObject({ starts: 1, average: 1 });
  });

  test("a role with no start to test has no average and no flag", () => {
    expect(balanceLab(setWith(shotStopper([2, 4, 6])), []).roles[0]).toMatchObject({ starts: 0, average: null, offTarget: false });
  });

  test("a role the set doesn't score isn't listed", () => {
    expect(balanceLab(EXAMPLE_SET, KEEPERS).roles).toEqual([]);
  });
});

describe("team instructions on the past seasons (#1541)", () => {
  type InstructionScoring = NonNullable<ScoringSet["instructions"]>[number];
  const line = (...stats: string[]) => ({ stats: stats.map((stat) => ({ stat, weight: 1 })), every: 1, points: 1 });
  const gungHo: InstructionScoring = { instruction: "gungHo", lines: [line("goals_scored", "assists"), line("goals_conceded")] };
  const shootOnSight: InstructionScoring = { instruction: "shootOnSight", lines: [line("att_obox_goal"), line("att_obox_miss", "ontarget_scoring_att")] };

  const getStuckIn: InstructionScoring = { instruction: "getStuckIn", lines: [line("goals_scored")] };
  const parkTheBus: InstructionScoring = { instruction: "parkTheBus", lines: [line("goals_scored")] };
  const [LEEDS, EVERTON] = [71, 13];
  /** A club's XI in one match, each starter on no goals but the last, on `goals`. */
  const xiOf = (club: number, places: readonly (StartPlace | undefined)[], goals: number, fixture = 1): PastStart[] =>
    places.map((at, index) => ({ season: 2024, player: index, fixture, kickoff: 1, club, ...(at && { at }), stats: { goals_scored: index === places.length - 1 ? goals : 0 } }));
  const FOUR_FOUR_TWO = placesIn("4-4-2");
  const FIVE_FOUR_ONE = placesIn("5-4-1");

  test("each instruction's average is for a whole XI, over each club's real XIs in a shape that allows it, in the set's order (S14.9, S14.19)", () => {
    // Leeds' 4-4-2 scores 2; Everton's 5-4-1 scores 1, and is the only one Park the bus's five at
    // the back allows; neither has Gung-ho's two at the back.
    const report = balanceLab({ ...EXAMPLE_SET, instructions: [getStuckIn, parkTheBus, gungHo, shootOnSight] }, [
      ...xiOf(LEEDS, FOUR_FOUR_TWO, 2),
      ...xiOf(EVERTON, FIVE_FOUR_ONE, 1).map((each) => ({ ...each, stats: { ...each.stats, assists: 0, goals_conceded: 0, ontarget_scoring_att: 0 } })),
    ]);
    expect(report.instructions).toEqual([
      { instruction: "getStuckIn", xis: 2, average: 1.5 },
      { instruction: "parkTheBus", xis: 1, average: 1 },
      { instruction: "gungHo", xis: 0, average: null },
      { instruction: "shootOnSight", missing: ["att_obox_goal", "att_obox_miss"] },
    ]);
    expect(report).toMatchObject({ xis: 2, xisShort: 0 });
  });

  test("a stat blank for one starter counts as 0, and the XI stays in (S14.21)", () => {
    const [blank, ...rest] = xiOf(LEEDS, FOUR_FOUR_TWO, 3);
    const report = balanceLab({ ...EXAMPLE_SET, instructions: [getStuckIn] }, [{ ...blank, stats: {} }, ...rest]);
    expect(report.instructions).toEqual([{ instruction: "getStuckIn", xis: 1, average: 3 }]);
  });

  test("the same club in another match is another XI, and a season with none of its stats is left out", () => {
    const older = xiOf(LEEDS, FOUR_FOUR_TWO, 0, 3).map((each) => ({ ...each, season: 2021, stats: { minutes: 90 } }));
    const report = balanceLab({ ...EXAMPLE_SET, instructions: [getStuckIn] }, [...xiOf(LEEDS, FOUR_FOUR_TWO, 2), ...xiOf(LEEDS, FOUR_FOUR_TWO, 0, 2), ...older]);
    expect(report.instructions).toEqual([{ instruction: "getStuckIn", xis: 2, average: 1 }]);
  });

  test("an XI short of a starter whose match gives him a position is scored on the ones it has, its shape read from them, and counted", () => {
    // One centre-back unplaced, so Everton stand four at the back: Park the bus doesn't allow it.
    const everton = xiOf(EVERTON, FIVE_FOUR_ONE.map((at, index) => (index === 3 ? undefined : at)), 1);
    const report = balanceLab({ ...EXAMPLE_SET, instructions: [getStuckIn, parkTheBus] }, everton);
    expect(report.instructions).toEqual([
      { instruction: "getStuckIn", xis: 1, average: 1 },
      { instruction: "parkTheBus", xis: 0, average: null },
    ]);
    expect(report).toMatchObject({ xis: 1, xisShort: 1 });
  });

  test("a line held to slots scores only the starters in them, on their slot from where they lined up", () => {
    const strikers: InstructionScoring = { instruction: "getStuckIn", lines: [{ ...line("goals_scored"), positions: ["ST"] }] };
    const leeds = xiOf(LEEDS, FOUR_FOUR_TWO, 2).map((start) => ({ ...start, stats: { goals_scored: 1 } }));
    expect(balanceLab({ ...EXAMPLE_SET, instructions: [strikers] }, leeds).instructions).toEqual([{ instruction: "getStuckIn", xis: 1, average: 2 }]);
  });

  test("an own stat in a line counts as the stats it adds up", () => {
    const set: ScoringSet = {
      ...EXAMPLE_SET,
      ownStats: [{ stat: "league:failed_crosses", name: "Failed crosses", shortCode: "FCR", parts: [{ stat: "total_cross", weight: 1 }, { stat: "accurate_cross", weight: -1 }] }],
      instructions: [{ instruction: "getItWide", lines: [line("league:failed_crosses")] }],
    };
    expect(balanceLab(set, []).instructions).toEqual([{ instruction: "getItWide", xis: 0, average: null }]);
    // Five crosses, two found: three failed, worked out before the line scores them.
    const leeds = xiOf(LEEDS, FOUR_FOUR_TWO, 0).map((each, index) => (index === 5 ? { ...each, stats: { total_cross: 5, accurate_cross: 2 } } : each));
    expect(balanceLab(set, leeds).instructions).toEqual([{ instruction: "getItWide", xis: 1, average: 3 }]);
  });

  test("a set scoring no instruction lists none", () => {
    expect(balanceLab(EXAMPLE_SET, KEEPERS).instructions).toEqual([]);
  });
});

describe("past starters with no position (S14.22, S14.23, S14.25; Craig, 13 Nov 2026, on #1541)", () => {
  const at = (player: number, place: StartPlace | undefined, season: number, kickoff: number): PastStart => ({ season, player, fixture: 1, kickoff, club: 1, ...(place && { at: place }), stats: {} });

  test("each starter whose match gives him no position is flagged, the first ones by season and kickoff", () => {
    const starts = [at(1, KEEPER, 2024, 1), at(2, UNDRAWN, 2024, 5), at(3, UNDRAWN, 2023, 9), at(4, undefined, 2024, 2)];
    expect(startersWithNoPosition(starts)).toEqual({ count: 3, first: [starts[2], starts[3], starts[1]] });
  });

  test(`only the first ${NO_POSITION_NAMED} are named, and every one counted`, () => {
    const starts = Array.from({ length: NO_POSITION_NAMED + 2 }, (_, index) => at(index, undefined, 2024, index));
    const { count, first } = startersWithNoPosition(starts);
    expect(count).toBe(NO_POSITION_NAMED + 2);
    expect(first).toEqual(starts.slice(0, NO_POSITION_NAMED));
  });
});

describe("where a past start stood", () => {
  test("S14.8 every place in every formation the table draws gives the slot of its position there", () => {
    expect(placesIn("4-2-3-1").map(slotOfStart)).toEqual(["GK", "FB", "CB", "CB", "FB", "CDM", "CDM", "W", "CAM", "W", "ST"]);
    expect(placesIn("5-3-2").map(slotOfStart)).toEqual(["GK", "WB", "CB", "CB", "CB", "WB", "CM", "CM", "CM", "ST", "ST"]);
    expect(slotOfStart({ formation: "4-4-2", line: 1, place: 4 })).toBeNull();
  });

  test("S14.19 an XI's shape is each of the eleven in a cell of his own, a back five five at the back", () => {
    const stats = { goals_scored: 1 };
    for (const formation of Object.keys(FORMATION_PLACES)) {
      const cells = placesIn(formation).map((at) => cellOfStart(at)!);
      expect(new Set(cells.map(cellKey)).size, formation).toBe(STARTER_COUNT);
      expect(cells.filter(({ area }) => area === "defence").length, formation).toBe(Number(formation[0]));
      // Park the bus takes only a back five.
      const set: ScoringSet = { ...EXAMPLE_SET, instructions: [{ instruction: "parkTheBus", lines: [{ stats: [{ stat: "goals_scored", weight: 1 }], every: 1, points: 1 }] }] };
      const starts = placesIn(formation).map((at) => ({ ...start(at, stats) }));
      expect(balanceLab(set, starts).instructions, formation).toMatchObject([{ xis: formation.startsWith("5") ? 1 : 0 }]);
    }
  });
});
