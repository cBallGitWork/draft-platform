import { describe, expect, test } from "vitest";
import { ALL_CELLS, GOALKEEPER_AREA, isOutOfPosition, type Cell } from "../../../convex/lineup/pitch";
import { TWO_AT_THE_BACK } from "../../../convex/lineup/presets";
import { POSITIONS, type Position } from "../../../convex/positions/positionTables";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { scoreTeam, type TeamPointsInput } from "../../../convex/scoring/teamPoints";
import type { MatchStats } from "../../../convex/scoring/values";
import { centreOf, pricedRole } from "../../support/convex/scoring.example";

// A man out of position scores as what he is (spec/06 `S06.20`, `S06.21`; spec/14 `S14.49`; Craig, 1 Jan
// 2027: "no role bonus if you played haaland wing?"). One starter is scored at a time.

const MAN = 9;
const LEFT_WING: Cell = { area: "attackingMidfield", lane: "left" };
const UP_FRONT = centreOf("attack");
const AT_THE_BACK = centreOf("defence");
const IN_MIDFIELD = centreOf("midfield");
const BEHIND_THE_STRIKER = centreOf("attackingMidfield");

/** A goal's points in each area, this file's own, so each answer below can be worked out by hand. */
const GOALS = { goalkeeper: 10, defence: 6, defensiveMidfield: 5, midfield: 5, attackingMidfield: 5, attack: 4 };

/** The first set with a role that pays and costs by the goal on every wing and up front, and an
 *  instruction with a line each way. */
const SET: ScoringSet = {
  ...FIRST_SCORING,
  rules: [...FIRST_SCORING.rules.filter(({ stat }) => stat !== "goals_scored"), { shape: "perAction", stat: "goals_scored", values: { byArea: GOALS } }],
  roles: [pricedRole("winger", "goals_scored", 1), pricedRole("poacher", "goals_scored", 1)],
  instructions: [{ instruction: "both", lines: [{ stats: [{ stat: "goals_scored", weight: 1 }], every: 1, points: 1 }, { stats: [{ stat: "assists", weight: 1 }], every: 1, points: -1 }] }],
};
const TEAM = { instructions: ["both"], backLine: null };

const scored = (stats: MatchStats, cell: Cell, positions: readonly Position[] | null, changes: Partial<TeamPointsInput> = {}) =>
  scoreTeam({
    lineup: { starters: [{ playerCode: MAN, ...cell }], bench: [] },
    matches: new Map([[MAN, [{ record: stats, final: true }]]]),
    set: SET,
    doubleGameweekRule: "bothMatches",
    substitutions: [],
    benchCells: new Map(),
    ...(positions !== null && { positions: new Map([[MAN, positions]]) }),
    ...changes,
  }).starters[0];
/** What the set's own rules give him at a slot, without a role or the team's instructions. */
const priceAt = (stats: MatchStats, cell: Cell) => scoreMatch(stats, { ...SET, roles: [] }, cell).total!;

const TWO_GOALS_AND_A_CLEAN_SHEET: MatchStats = { minutes: 90, goals_scored: 2, clean_sheets: 1 };

describe("out of position", () => {
  test("S06.21 Haaland on the wing with two goals and a clean sheet gets a striker's goals and no clean sheet", () => {
    const haaland = scored(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING, ["ST"]);
    // 2 for the 90 minutes and two goals at 4; on the wing it would be 2 + 2 x 5 + 1 for the clean sheet.
    expect(haaland.points).toBe(10);
    expect(haaland.points).toBe(priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, UP_FRONT));
    expect(haaland.cell).toEqual(LEFT_WING);
  });

  test("S06.21 he plays no role there, whatever the lineup gave him, neither its points nor its costs", () => {
    const withARole = { lineup: { starters: [{ playerCode: MAN, ...LEFT_WING, role: "winger" }], bench: [] } };
    const haaland = scored(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING, ["ST"], withARole);
    expect(haaland.role).toBeUndefined();
    expect(haaland.points).toBe(priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, UP_FRONT));
    expect(scored(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING, ["W"], withARole).points).toBe(priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING) + 2);
  });

  test("S06.21 S05.101 no team instruction pays him or costs him, nor does two at the back", () => {
    const stats = { ...TWO_GOALS_AND_A_CLEAN_SHEET, assists: 1 };
    const haaland = scored(stats, LEFT_WING, ["ST"], { team: TEAM });
    expect(haaland.points).toBe(priceAt(stats, UP_FRONT));
    expect(haaland.matches[0].instructions ?? []).toEqual([]);
    const beaten = { minutes: 90, goals_conceded: 4 };
    expect(scored(beaten, IN_MIDFIELD, ["CB"], { team: { instructions: [], backLine: { formation: "2-3-5", scoring: TWO_AT_THE_BACK } } }).points).toBe(priceAt(beaten, AT_THE_BACK));
    expect(scored(stats, UP_FRONT, ["ST"], { team: TEAM, set: { ...SET, roles: [] } }).points).toBe(priceAt(stats, UP_FRONT) + 2 - 1);
  });

  test("S06.21 a man natural in two positions scores as the better of them, match by match", () => {
    const clean = { minutes: 90, clean_sheets: 1 };
    const leaky = { minutes: 90, goals_conceded: 4 };
    const both = new Map([[MAN, [{ record: clean, final: true }, { record: leaky, final: true }]]]);
    const man = scored(clean, LEFT_WING, ["CB", "CM"], { matches: both });
    expect(man.pricedCells?.map(({ area }) => area)).toEqual(["defence", "midfield"]);
    expect(man.points).toBe(priceAt(clean, AT_THE_BACK) + priceAt(leaky, IN_MIDFIELD));
  });

  test("S06.21 a second striker, who has no slot of his own, scores as the better of behind the striker and up front", () => {
    const man = scored(TWO_GOALS_AND_A_CLEAN_SHEET, centreOf("midfield"), ["SS"]);
    expect(man.points).toBe(Math.max(priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, BEHIND_THE_STRIKER), priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, UP_FRONT)));
  });

  const WING_BACK: Cell = { area: "defensiveMidfield", lane: "left" };
  test.each<[string, Position[], Cell, Cell]>([
    ["Rice, a DM and CM, at wing back", ["CDM", "CM"], WING_BACK, IN_MIDFIELD],
    ["João Pedro, an AM and ST, on the wing", ["CAM", "ST"], LEFT_WING, BEHIND_THE_STRIKER],
  ])("S06.25 %s plays no role and scores as his own position", (_, positions, cell, own) => {
    const man = scored(TWO_GOALS_AND_A_CLEAN_SHEET, cell, positions, { lineup: { starters: [{ playerCode: MAN, ...cell, role: "winger" }], bench: [] } });
    expect(man.role).toBeUndefined();
    expect(man.points).toBe(priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, own));
  });

  test("S06.25 Palmer, an AM and W, is natural on the wing and keeps his role there", () => {
    const withARole = { lineup: { starters: [{ playerCode: MAN, ...LEFT_WING, role: "winger" }], bench: [] } };
    expect(scored(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING, ["CAM", "W"], withARole)).toMatchObject({ role: "winger", points: priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, LEFT_WING) + 2 });
  });

  test("S06.6 a slot of nearly the same job is natural: a holding midfielder in central midfield keeps his role and the slot's points", () => {
    const withARole = { lineup: { starters: [{ playerCode: MAN, ...IN_MIDFIELD, role: "attackingEight" }], bench: [] }, set: { ...SET, roles: [pricedRole("attackingEight", "goals_scored", 1)] } };
    const man = scored(TWO_GOALS_AND_A_CLEAN_SHEET, IN_MIDFIELD, ["CDM"], withARole);
    expect(man).toMatchObject({ role: "attackingEight", points: priceAt(TWO_GOALS_AND_A_CLEAN_SHEET, IN_MIDFIELD) + 2 });
    expect(man.pricedCells).toBeUndefined();
  });
});

describe("nobody out of position", () => {
  const STATS: MatchStats = { minutes: 90, goals_scored: 1, assists: 1, clean_sheets: 1, goals_conceded: 2, saves: 3, yellow_cards: 1 };

  test("S06.21 in every slot he plays, a man of every position scores just as he did by the slot", () => {
    for (const position of POSITIONS) {
      for (const cell of ALL_CELLS.filter((each) => !isOutOfPosition([position], each))) {
        expect(scored(STATS, cell, [position], { team: TEAM }), `${position} ${cell.area} ${cell.lane}`).toEqual(scored(STATS, cell, null, { team: TEAM }));
      }
    }
  });

  test("S06.21 with no positions given, as a gameweek kept before the rule, every slot scores by itself", () => {
    for (const cell of ALL_CELLS.filter(({ area }) => area !== GOALKEEPER_AREA)) {
      expect(scored(STATS, cell, null, { set: { ...SET, roles: [] } }).points).toBe(priceAt(STATS, cell));
    }
  });

  test("S22.19 a classic league never reads them: each man scores by his line", () => {
    const lines = new Map([[MAN, "FWD" as const]]);
    expect(scored(STATS, LEFT_WING, ["ST"], { lines })).toEqual(scored(STATS, LEFT_WING, null, { lines }));
  });
});
