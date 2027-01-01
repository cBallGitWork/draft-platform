import { describe, expect, test } from "vitest";
import { lineupProblems, namedCodes, withUnmovedSetAside, type Lineup, type LineupInForce, type LineupProblem, type Placement } from "../../../convex/lineup/lineup";
import { standingProblems } from "../../../convex/lineup/standing";
import { everyRoleOf } from "../../../convex/lineup/roles";
import { fourFourTwo, KEEPER, LEFT_BACK, LEFT_CENTRE_BACK, LEFT_MIDFIELDER, OTHER_STRIKER, startersPositions as positions, STRIKER } from "../../support/convex/autoSubs.harness";
import { FIRST_SUB, openLimits, withPositions } from "../../support/convex/lineup.harness";
import type { Area, Lane } from "../../../convex/lineup/pitch";

// autoSubs.harness's 4-4-2, which numbers its starters 1 to 11; each plays his area's usual
// position. This is the one only this file names.
const RIGHT_BACK = 5;

/** The 4-4-2 with one starter moved to another cell. */
function moved(playerCode: number, area: string, lane: string): Lineup {
  const move = (starter: Placement) => (starter.playerCode === playerCode ? { playerCode, area, lane } : starter);
  return { ...fourFourTwo, starters: fourFourTwo.starters.map(move) };
}

describe("where a player may stand", () => {
  test("a centre back fills a full back's cell on either flank", () => {
    const backFour = fourFourTwo.starters.filter((starter) => starter.area === "defence");
    expect(backFour.map((back) => [back.lane, positions.get(back.playerCode)])).toEqual([
      ["left", ["CB"]],
      ["leftCentre", ["CB"]],
      ["rightCentre", ["CB"]],
      ["right", ["CB"]],
    ]);

    expect(lineupProblems(fourFourTwo, positions, openLimits())).toEqual([]);
  });

  test("a full back plays either flank, and the centre too", () => {
    const fullBacks = withPositions(withPositions(positions, LEFT_BACK, ["FB"]), RIGHT_BACK, ["FB"]);
    const fullBackInTheMiddle = moved(LEFT_BACK, "defence", "centre");

    expect(lineupProblems(fourFourTwo, fullBacks, openLimits())).toEqual([]);
    expect(lineupProblems(fullBackInTheMiddle, fullBacks, openLimits())).toEqual([]);
  });

  test("any one of a player's positions is enough", () => {
    const keeperWhoStrikes = withPositions(positions, STRIKER, ["GK", "ST"]);

    expect(lineupProblems(fourFourTwo, keeperWhoStrikes, openLimits())).toEqual([]);
  });

  // Each cell free in the 4-4-2.
  const WING_BACK_CELLS: [Area, Lane][] = [
    ["defence", "centre"],
    ["defensiveMidfield", "left"],
    ["defensiveMidfield", "right"],
  ];
  test.each(WING_BACK_CELLS)("a wing back stands in %s, %s", (area, lane) => {
    const wingBack = withPositions(positions, LEFT_MIDFIELDER, ["WB"]);

    expect(lineupProblems(moved(LEFT_MIDFIELDER, area, lane), wingBack, openLimits())).toEqual([]);
  });

  const NOT_WING_BACK_CELLS: [Area, Lane][] = [
    ["defensiveMidfield", "centre"],
    ["midfield", "centre"],
    ["midfield", "left"],
  ];
  test.each(NOT_WING_BACK_CELLS)("S06.20 a wing back may stand out of position in %s, %s", (area, lane) => {
    const wingBack = withPositions(positions, LEFT_MIDFIELDER, ["WB"]);
    expect(lineupProblems(moved(LEFT_MIDFIELDER, area, lane), wingBack, openLimits())).toEqual([]);
  });

  test("S06.20 Evanilson, whose only position is ST, is refused everywhere but up front, in wide midfield and behind the striker alike; an AM and ST fills in on the wing", () => {
    const evanilson = withPositions(positions, LEFT_MIDFIELDER, ["ST"]);
    expect(lineupProblems(moved(LEFT_MIDFIELDER, "midfield", "left"), evanilson, openLimits())).toEqual([
      { kind: "outsideHisAreas", playerCode: LEFT_MIDFIELDER, area: "midfield", lane: "left", positions: ["ST"] },
    ]);
    for (const lane of ["left", "centre"] as const) {
      expect(lineupProblems(moved(LEFT_MIDFIELDER, "attackingMidfield", lane), evanilson, openLimits())).toMatchObject([{ kind: "outsideHisAreas", positions: ["ST"] }]);
    }
    const joaoPedro = withPositions(positions, LEFT_MIDFIELDER, ["CAM", "ST"]);
    expect(lineupProblems(moved(LEFT_MIDFIELDER, "attackingMidfield", "left"), joaoPedro, openLimits())).toEqual([]);
  });

  test("S06.26 one a line-up saved before it left too far away never makes it illegal at the deadline, and a save leaves him there once", () => {
    const evanilson = withPositions(positions, LEFT_MIDFIELDER, ["ST"]);
    const rules = openLimits();
    expect(standingProblems(fourFourTwo, evanilson, rules)).toEqual([]);
    const saved = (inForce: LineupInForce) => withUnmovedSetAside(lineupProblems(fourFourTwo, evanilson, rules), fourFourTwo.starters, inForce, 2);
    expect(saved({ fromGameweek: 1, starters: fourFourTwo.starters })).toEqual({ problems: [], kept: [LEFT_MIDFIELDER] });
    expect(saved({ fromGameweek: 1, starters: fourFourTwo.starters, keptOutOfPosition: [LEFT_MIDFIELDER] }).problems).toHaveLength(1);
  });

  test("S06.20 Saka at centre-back is refused: only a defender plays there", () => {
    const saka = withPositions(positions, LEFT_MIDFIELDER, ["W"]);
    expect(lineupProblems(moved(LEFT_MIDFIELDER, "defence", "centre"), saka, openLimits())).toEqual([
      { kind: "outsideHisAreas", playerCode: LEFT_MIDFIELDER, area: "defence", lane: "centre", positions: ["W"] },
    ]);
  });

  test("a striker in goal is outside his areas", () => {
    const strikerInGoal = withPositions(positions, KEEPER, ["ST"]);

    expect(lineupProblems(fourFourTwo, strikerInGoal, openLimits())).toEqual([
      { kind: "outsideHisAreas", playerCode: KEEPER, area: "goalkeeper", lane: "centre", positions: ["ST"] },
    ]);
  });

  test("a starter who lost his position still counts in his area, so his outsideHisAreas stands alone", () => {
    const exactlyFourInDefence = openLimits({ defence: { minimum: 4, maximum: 4 } });
    const lostDefence = withPositions(positions, LEFT_CENTRE_BACK, ["ST"]);

    expect(lineupProblems(fourFourTwo, lostDefence, exactlyFourInDefence)).toEqual([
      { kind: "outsideHisAreas", playerCode: LEFT_CENTRE_BACK, area: "defence", lane: "leftCentre", positions: ["ST"] },
    ]);
  });

  test("a starter with no positions given is reported, not taken to fit nowhere or anywhere", () => {
    const unknown = new Map(positions);
    unknown.delete(STRIKER);

    expect(lineupProblems(fourFourTwo, unknown, openLimits())).toEqual([
      { kind: "positionsUnknown", playerCode: STRIKER },
    ]);
  });
});

describe("the grid", () => {
  test.each([
    ["wingBack", "left"],
    ["attack", "farRight"],
  ])("a starter in %s, %s is refused: no such cell", (area, lane) => {
    expect(lineupProblems(moved(STRIKER, area, lane), positions, openLimits())).toEqual([
      { kind: "noSuchCell", playerCode: STRIKER, area, lane },
    ]);
  });

  test("two players in one cell are both named", () => {
    const shared = moved(OTHER_STRIKER, "attack", "leftCentre");

    expect(lineupProblems(shared, positions, openLimits())).toEqual([
      { kind: "cellShared", area: "attack", lane: "leftCentre", playerCodes: [STRIKER, OTHER_STRIKER] },
    ]);
  });
});

describe("who is in the lineup", () => {
  const withBench = (bench: number[]): Lineup => ({ ...fourFourTwo, bench });

  test.each([
    ["ten", fourFourTwo.starters.slice(0, -1)],
    ["twelve", [...fourFourTwo.starters, { playerCode: FIRST_SUB, area: "attack", lane: "centre" }]],
  ])("%s starters is the wrong number", (_, starters) => {
    const lineup: Lineup = { starters, bench: fourFourTwo.bench.filter((code) => code !== FIRST_SUB) };
    const firstSubStrikes = withPositions(positions, FIRST_SUB, ["ST"]);

    expect(lineupProblems(lineup, firstSubStrikes, openLimits())).toEqual([
      { kind: "wrongStarterCount", starterCount: starters.length },
    ]);
  });

  test.each([
    ["a starter also on the bench", STRIKER],
    ["a sub on the bench twice", FIRST_SUB],
  ])("%s is in the lineup twice", (_, playerCode) => {
    const lineup = withBench([...fourFourTwo.bench, playerCode]);

    expect(lineupProblems(lineup, positions, openLimits())).toEqual([{ kind: "playerTwice", playerCode }]);
  });

  test("a starter in two cells is in the lineup twice", () => {
    const twoCells: Lineup = {
      ...fourFourTwo,
      starters: [...fourFourTwo.starters.slice(0, -1), { playerCode: STRIKER, area: "attack", lane: "centre" }],
    };

    expect(lineupProblems(twoCells, positions, openLimits())).toEqual([{ kind: "playerTwice", playerCode: STRIKER }]);
  });

  test("an empty bench is legal: its size isn't a rule", () => {
    expect(lineupProblems(withBench([]), positions, openLimits())).toEqual([]);
  });
});

describe("the league's area limits", () => {
  test("an area over its maximum is refused, with its count", () => {
    const rules = openLimits({ defence: { minimum: 0, maximum: 3 } });

    expect(lineupProblems(fourFourTwo, positions, rules)).toEqual([
      { kind: "aboveMaximum", area: "defence", starterCount: 4, maximum: 3 },
    ]);
  });

  test("an area under its minimum is refused, with its count", () => {
    const rules = openLimits({ defensiveMidfield: { minimum: 1, maximum: 2 } });

    expect(lineupProblems(fourFourTwo, positions, rules)).toEqual([
      { kind: "belowMinimum", area: "defensiveMidfield", starterCount: 0, minimum: 1 },
    ]);
  });

  test("an area exactly at its limits is legal", () => {
    const rules = openLimits({ defence: { minimum: 4, maximum: 4 }, attack: { minimum: 2, maximum: 2 } });

    expect(lineupProblems(fourFourTwo, positions, rules)).toEqual([]);
  });

  test("every reason is given, not only the first", () => {
    const lineup = moved(OTHER_STRIKER, "attack", "leftCentre");
    const rules = openLimits({ defence: { minimum: 0, maximum: 3 }, goalkeeper: { minimum: 2, maximum: 2 } });

    expect(lineupProblems(lineup, positions, rules)).toEqual([
      { kind: "cellShared", area: "attack", lane: "leftCentre", playerCodes: [STRIKER, OTHER_STRIKER] },
      { kind: "belowMinimum", area: "goalkeeper", starterCount: 1, minimum: 2 },
      { kind: "aboveMaximum", area: "defence", starterCount: 4, maximum: 3 },
    ]);
  });

  test.each([
    ["a minimum over its maximum", { minimum: 3, maximum: 2 }],
    ["a negative minimum", { minimum: -1, maximum: 2 }],
    ["a fraction", { minimum: 0, maximum: 2.5 }],
  ])("%s is the league's mistake, thrown", (_, limit) => {
    expect(() => lineupProblems(fourFourTwo, positions, openLimits({ midfield: limit }))).toThrow(
      `not midfield ${limit.minimum}–${limit.maximum}`,
    );
  });
});

test("a lineup names its starters' codes in order, then the bench", () => {
  const lineup: Lineup = {
    starters: [
      { playerCode: 7, area: "attack", lane: "centre" },
      { playerCode: 3, area: "defence", lane: "left" },
    ],
    bench: [9, 1],
  };
  expect(namedCodes(lineup)).toStrictEqual([7, 3, 9, 1]);
});

describe("a save sets aside a starter who lost a position, left where he stood (#1589)", () => {
  const strikerAt = fourFourTwo.starters.find(({ playerCode }) => playerCode === STRIKER)!;
  const [firstRole, secondRole] = everyRoleOf({ area: strikerAt.area as Area, lane: strikerAt.lane as Lane });
  const withRole = (role: string): Placement[] => fourFourTwo.starters.map((starter) => (starter.playerCode === STRIKER ? { ...starter, role } : starter));
  const roleNotHis: LineupProblem = { kind: "roleNotHis", playerCode: STRIKER, role: firstRole.key, positions: ["CAM"] };
  const GAMEWEEK = 9;

  test("in the cell and role he holds in the lineup in force, until a gameweek after one that kept him", () => {
    const inForce = { fromGameweek: GAMEWEEK - 1, starters: withRole(firstRole.key) };
    expect(withUnmovedSetAside([roleNotHis], withRole(firstRole.key), inForce, GAMEWEEK)).toEqual({ problems: [], kept: [STRIKER] });
    // Saved again before the same deadline.
    const keptThisGameweek = { ...inForce, fromGameweek: GAMEWEEK, keptOutOfPosition: [STRIKER] };
    expect(withUnmovedSetAside([roleNotHis], withRole(firstRole.key), keptThisGameweek, GAMEWEEK).kept).toEqual([STRIKER]);
    const keptBefore = { ...inForce, keptOutOfPosition: [STRIKER] };
    expect(withUnmovedSetAside([roleNotHis], withRole(firstRole.key), keptBefore, GAMEWEEK).problems).toEqual([roleNotHis]);
  });

  test("never once given another role, nor with no lineup in force, nor any other problem", () => {
    const inForce = { fromGameweek: GAMEWEEK, starters: withRole(firstRole.key) };
    expect(withUnmovedSetAside([roleNotHis], withRole(secondRole.key), inForce, GAMEWEEK).problems).toEqual([roleNotHis]);
    expect(withUnmovedSetAside([roleNotHis], withRole(firstRole.key), null, GAMEWEEK).problems).toEqual([roleNotHis]);
    const twice: LineupProblem = { kind: "playerTwice", playerCode: STRIKER };
    expect(withUnmovedSetAside([twice], fourFourTwo.starters, { fromGameweek: GAMEWEEK, starters: fourFourTwo.starters }, GAMEWEEK).problems).toEqual([twice]);
  });
});
