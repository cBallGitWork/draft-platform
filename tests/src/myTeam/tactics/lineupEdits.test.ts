// The lineup being set on the Tactics tab (#14): the bench order, swaps, presets, and when two
// lineups stand the same. Where a player picked up can go, and why a drop is refused, are in
// lineupMoves.test.ts.

import { describe, expect, it } from "vitest";
import type { Cell } from "../../../../convex/lineup/pitch";
import type { Position } from "../../../../convex/positions/positionTables";
import {
  benchedAt,
  openingLineup,
  sameLineup,
  shownLineup,
  swapped,
  withRole,
  type RatingsOf,
} from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import type { RoleStars } from "../../../../convex/stars/starsShape";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

const KEEPER = { playerCode: 1, ...KEEPER_CELL } as const;
const BACK = { playerCode: 2, area: "defence", lane: "left" } as const;
const DRAFT = { starters: [KEEPER, BACK], bench: [3, 4] };
/** No stars: everyone dropped starts on the slot's first role. */
const NO_STARS: RatingsOf = () => [];
/** No positions known: every role a slot offers may be taken. */
const ANY_ROLE = () => [];

describe("a move", () => {
  it("to a place on the bench puts a bench player there, up or down", () => {
    expect(benchedAt(DRAFT, 3, 1)).toEqual({ starters: [KEEPER, BACK], bench: [4, 3] }); // down one
    expect(benchedAt(DRAFT, 4, 0)).toEqual({ starters: [KEEPER, BACK], bench: [4, 3] }); // up one
  });

  it("of a starter to the bench throws: he leaves the pitch only by a swap (Craig, 4 Nov 2026)", () => {
    expect(() => benchedAt(DRAFT, 2, 0)).toThrow(/only by a swap/);
  });

  it("past either end of the bench is that end", () => {
    expect(benchedAt(DRAFT, 4, -1).bench).toEqual([4, 3]);
    expect(benchedAt(DRAFT, 3, 9).bench).toEqual([4, 3]);
  });
});

describe("the same lineup", () => {
  it("is the same players in the same cells whatever order the starters are listed in", () => {
    expect(sameLineup(DRAFT, { starters: [BACK, KEEPER], bench: [3, 4] })).toBe(true);
  });

  it("isn't with the bench in another order", () => {
    expect(sameLineup(DRAFT, { starters: [KEEPER, BACK], bench: [4, 3] })).toBe(false);
  });
});

it("opens on the lineup the server holds, a team's first until its manager saves one (spec/05)", () => {
  const lineup = { fromGameweek: null, starters: [KEEPER], bench: [7, 5, 6], leftSquad: [], joinedBench: [], vacated: [] };
  expect(openingLineup({ lineup, classicFormations: [] })).toEqual({ starters: [KEEPER], bench: [7, 5, 6] });
});

describe("a lineup saved on a classic (#991)", () => {
  const lineup = { fromGameweek: 3, starters: [KEEPER], bench: [7], leftSquad: [], joinedBench: [], vacated: [], classic: "Keegan's Newcastle" };
  const KEEGANS = { name: "Keegan's Newcastle", subtitle: "", description: "", cells: [], instructions: { attacking: "", defensive: "" } };

  it("opens on it while the league holds it", () => {
    expect(openingLineup({ lineup, classicFormations: [KEEGANS] }).classicFormation).toBe("Keegan's Newcastle");
  });

  it("opens on no classic once the league has dropped or renamed it, so his next save stands", () => {
    expect(openingLineup({ lineup, classicFormations: [{ ...KEEGANS, name: "Keegan's Newcastle 1996" }] })).toEqual({ starters: [KEEPER], bench: [7] });
  });
});

describe("the lineup shown", () => {
  /** The lineup the server holds, which the screen opened on. */
  const OPENING = { starters: [KEEPER], bench: [2, 3, 4] };

  it("is the manager's edit against the squad now: who left drops out and who joined goes to the end of the bench", () => {
    expect(shownLineup(DRAFT, OPENING, [1, 3, 4, 9])).toEqual({ starters: [KEEPER], bench: [3, 4, 9], vacated: [BACK] });
  });

  it("is the held lineup while there is no edit", () => {
    expect(shownLineup(null, OPENING, [1, 3, 4, 9])).toBe(OPENING);
  });
});

/** Who plays where in the preset tests: a keeper, two defenders, a striker, a wide midfielder, three
 *  holding midfielders, one also a full back and one also a number ten. */
const PRESET_POSITIONS: Record<number, Position[]> = {
  1: ["GK"], 2: ["CB"], 5: ["ST"], 6: ["WM"], 7: ["FB"], 8: ["CDM"], 9: ["FB", "CDM"], 10: ["CDM", "CAM"],
};
const PLAYS = { positionsOf: (playerCode: number) => PRESET_POSITIONS[playerCode] ?? [] };

describe("a preset picked (spec/05; Craig, 26 Oct 2026)", () => {
  const cell = (area: Cell["area"], lane: Cell["lane"]) => ({ area, lane });
  const FOUR_BACK = [cell("goalkeeper", "centre"), cell("defence", "left"), cell("defence", "leftCentre"), cell("defence", "rightCentre"), cell("defence", "right")];

  it("moves each starter to a free cell of the shape in his own area, the nearest lane first", () => {
    const draft = { starters: [KEEPER, { playerCode: 2, area: "defence", lane: "centre" } as const], bench: [3] };
    expect(reshaped(draft, FOUR_BACK, PLAYS, NO_STARS)).toEqual({
      starters: [KEEPER, { playerCode: 2, area: "defence", lane: "leftCentre" }],
      bench: [3],
    });
  });

  it("puts anyone the shape has no room for at the front of the bench, back to front", () => {
    const draft = {
      starters: [KEEPER, { playerCode: 5, area: "attack", lane: "centre" } as const, { playerCode: 6, area: "midfield", lane: "left" } as const],
      bench: [3],
    };
    expect(reshaped(draft, FOUR_BACK, PLAYS, NO_STARS)).toEqual({ starters: [KEEPER], bench: [6, 5, 3] });
  });

  it("two starters in an area take its cells in turn, never the same one", () => {
    const draft = { starters: [{ playerCode: 2, area: "defence", lane: "left" } as const, { playerCode: 7, area: "defence", lane: "leftCentre" } as const], bench: [] };
    const result = reshaped(draft, [cell("defence", "left"), cell("defence", "right")], PLAYS, NO_STARS);
    expect(result.starters).toEqual([{ playerCode: 2, area: "defence", lane: "left" }, { playerCode: 7, area: "defence", lane: "right" }]);
  });

  it("moves a starter with no room in his area to the nearest one he plays: 4-4-2's midfield into 4-2-3-1's holding pair (Craig, 1 Nov 2026)", () => {
    const draft = { starters: [KEEPER, { playerCode: 8, area: "midfield", lane: "leftCentre" } as const], bench: [3] };
    expect(reshaped(draft, [KEEPER, cell("defensiveMidfield", "leftCentre"), cell("defensiveMidfield", "rightCentre")], PLAYS, NO_STARS)).toEqual({
      starters: [KEEPER, { playerCode: 8, area: "defensiveMidfield", lane: "leftCentre" }],
      bench: [3],
    });
  });

  it("takes the deeper of two areas as near as each other", () => {
    const draft = { starters: [{ playerCode: 10, area: "midfield", lane: "centre" } as const], bench: [] };
    expect(reshaped(draft, [cell("defensiveMidfield", "centre"), cell("attackingMidfield", "centre")], PLAYS, NO_STARS).starters).toEqual([
      { playerCode: 10, area: "defensiveMidfield", lane: "centre" },
    ]);
  });

  it("fills everyone's own area first, so a player moved across never takes the cell its own player needed", () => {
    const draft = { starters: [{ playerCode: 9, area: "defence", lane: "left" } as const, { playerCode: 8, area: "defensiveMidfield", lane: "centre" } as const], bench: [] };
    expect(reshaped(draft, [cell("defensiveMidfield", "centre")], PLAYS, NO_STARS)).toEqual({
      starters: [{ playerCode: 8, area: "defensiveMidfield", lane: "centre" }],
      bench: [9],
    });
  });

  it("never puts a starter in a cell of his own area he doesn't play", () => {
    const wingBack = { positionsOf: () => ["WB"] as Position[] };
    const draft = { starters: [{ playerCode: 4, area: "midfield", lane: "left" } as const], bench: [] };
    expect(reshaped(draft, [cell("midfield", "centre")], wingBack, NO_STARS)).toEqual({ starters: [], bench: [4] });
  });
});

describe("a preset picked fills its empty slots from the bench (Craig, 1 Nov 2026; #1025)", () => {
  const cell = (area: Cell["area"], lane: Cell["lane"]) => ({ area, lane });

  it("S05.89 takes bench players who play an empty slot, one in his own position first, and leaves the rest on the bench", () => {
    const draft = { starters: [KEEPER], bench: [3, 5, 2, 7] };
    const shape = [KEEPER, cell("defence", "left"), cell("attack", "centre")];
    expect(reshaped(draft, shape, PLAYS, NO_STARS)).toEqual({
      starters: [KEEPER, { playerCode: 5, area: "attack", lane: "centre" }, { playerCode: 7, area: "defence", lane: "left" }],
      bench: [3, 2],
    });
  });

  it("puts a winger benched by a 4-4-2 back in its wide midfield", () => {
    const winger = { positionsOf: () => ["W"] as Position[] };
    const draft = { starters: [{ playerCode: 11, area: "attackingMidfield", lane: "left" } as const], bench: [] };
    expect(reshaped(draft, [cell("midfield", "left")], winger, NO_STARS).starters).toEqual([{ playerCode: 11, area: "midfield", lane: "left" }]);
  });
});

describe("a preset picked falls back to best fit when own area first leaves a starter out or a slot empty (S05.36; #1025)", () => {
  const cell = (area: Cell["area"], lane: Cell["lane"]) => ({ area, lane });
  const SHAPE = [cell("defence", "leftCentre"), cell("defensiveMidfield", "centre")];

  it("moves a starter across so one who plays only his own area keeps a place", () => {
    const draft = { starters: [{ playerCode: 2, area: "defence", lane: "centre" } as const, { playerCode: 9, area: "defence", lane: "left" } as const], bench: [] };
    expect(reshaped(draft, SHAPE, PLAYS, NO_STARS)).toEqual({
      starters: [{ playerCode: 2, area: "defence", lane: "leftCentre" }, { playerCode: 9, area: "defensiveMidfield", lane: "centre" }],
      bench: [],
    });
  });

  it("moves a starter across so a bench player fills the slot left empty", () => {
    const draft = { starters: [{ playerCode: 9, area: "defence", lane: "left" } as const], bench: [3, 2] };
    expect(reshaped(draft, SHAPE, PLAYS, NO_STARS)).toEqual({
      starters: [{ playerCode: 9, area: "defensiveMidfield", lane: "centre" }, { playerCode: 2, area: "defence", lane: "leftCentre" }],
      bench: [3],
    });
  });

  it("keeps own area first where best fit starts no more and fills no more", () => {
    const draft = { starters: [{ playerCode: 9, area: "defence", lane: "left" } as const, { playerCode: 8, area: "defensiveMidfield", lane: "centre" } as const], bench: [5] };
    expect(reshaped(draft, [cell("defensiveMidfield", "centre"), cell("attack", "centre")], PLAYS, NO_STARS)).toEqual({
      starters: [{ playerCode: 8, area: "defensiveMidfield", lane: "centre" }, { playerCode: 5, area: "attack", lane: "centre" }],
      bench: [9],
    });
  });
});

describe("S05.89 a man's own position when the shape changes", () => {
  const back = (playerCode: number, lane: Cell["lane"]) => ({ playerCode, area: "defence", lane }) as const;
  const FOUR: Cell[] = (["left", "leftCentre", "rightCentre", "right"] as const).map((lane) => ({ area: "defence", lane }));
  const [ONE, TWO, THREE, LEFT, RIGHT] = [1, 2, 3, 4, 5];
  const rules = { positionsOf: (playerCode: number): Position[] => (playerCode === LEFT || playerCode === RIGHT ? ["FB"] : ["CB"]) };
  const laneOf = (lineup: ReturnType<typeof reshaped>) => Object.fromEntries(lineup.starters.map(({ playerCode, lane }) => [playerCode, lane]));

  it("the odd centre-back out of a back five goes, not a full-back", () => {
    const five = { starters: [back(LEFT, "left"), back(ONE, "leftCentre"), back(TWO, "centre"), back(THREE, "rightCentre"), back(RIGHT, "right")], bench: [] };
    const after = reshaped(five, FOUR, rules, NO_STARS);
    expect(laneOf(after)).toEqual({ [LEFT]: "left", [ONE]: "leftCentre", [THREE]: "rightCentre", [RIGHT]: "right" });
    expect(after.bench).toEqual([TWO]);
  });

  it("a centre-back his manager put at full-back stays there while the shape keeps the slot", () => {
    const chosen = { starters: [back(ONE, "left"), back(LEFT, "leftCentre"), back(TWO, "rightCentre"), back(RIGHT, "right")], bench: [] };
    expect(laneOf(reshaped(chosen, FOUR, rules, NO_STARS))).toEqual({ [ONE]: "left", [LEFT]: "leftCentre", [TWO]: "rightCentre", [RIGHT]: "right" });
  });
});

describe("a role (spec/05 Roles)", () => {
  it("given, is the starter's until he moves; the same lineup with another role isn't the same", () => {
    const given = withRole(DRAFT, 2, "defensiveFullBack");
    expect(given.starters[1]).toEqual({ ...BACK, role: "defensiveFullBack" });
    expect(sameLineup(given, DRAFT)).toBe(false);
    const other = { playerCode: 7, area: "defence", lane: "centre" } as const;
    expect(swapped({ ...given, starters: [...given.starters, other] }, 2, 7, NO_STARS, ANY_ROLE).starters.at(-1)).toEqual({ playerCode: 2, area: "defence", lane: "centre" });
  });

  it("kept by a preset that puts him in a slot offering it, dropped where it isn't offered", () => {
    const given = withRole(DRAFT, 2, "defensiveFullBack");
    expect(reshaped(given, [KEEPER, { area: "defence", lane: "left" }], PLAYS, NO_STARS).starters[1]).toEqual({ ...BACK, role: "defensiveFullBack" });
    expect(reshaped(given, [KEEPER, { area: "defence", lane: "centre" }], PLAYS, NO_STARS).starters[1]).toEqual({ playerCode: 2, area: "defence", lane: "centre" });
  });
});

describe("the role a player dropped into a slot starts on: his most stars there (spec/05 Roles; #11)", () => {
  const DEFENCE_STARS: RoleStars[] = [
    { area: "defence", role: "overlappingFullBack", stars: 2 },
    { area: "defence", role: "defensiveFullBack", stars: 4 },
    { area: "defence", role: "ballPlayingDefender", stars: 3.5 },
  ];
  const ratingsOf: RatingsOf = (playerCode) => (playerCode === 3 || playerCode === 2 ? DEFENCE_STARS : []);
  const RIGHT_BACK = { area: "defence", lane: "right" } as const;
  const CENTRE_BACK = { area: "defence", lane: "centre" } as const;

  it("swapped off the bench, at full back or in the centre", () => {
    const centre = { starters: [KEEPER, { playerCode: 2, ...CENTRE_BACK }], bench: [3, 4] };
    expect(swapped(DRAFT, 3, 2, ratingsOf, ANY_ROLE).starters[1]).toEqual({ ...BACK, playerCode: 3, role: "defensiveFullBack" });
    expect(swapped(centre, 3, 2, ratingsOf, ANY_ROLE).starters[1]).toEqual({ playerCode: 3, ...CENTRE_BACK, role: "ballPlayingDefender" });
  });

  it("the slot's first, saved as none, on a tie or with no stars", () => {
    const level: RatingsOf = () => [
      { area: "defence", role: "overlappingFullBack", stars: 3 },
      { area: "defence", role: "defensiveFullBack", stars: 3 },
    ];
    expect(swapped(DRAFT, 3, 2, level, ANY_ROLE).starters[1]).toEqual({ ...BACK, playerCode: 3 });
    expect(swapped(DRAFT, 4, 2, ratingsOf, ANY_ROLE).starters[1]).toEqual({ ...BACK, playerCode: 4 });
  });

  it("swapped: each on his best role in the other's slot", () => {
    expect(swapped(DRAFT, 3, 2, ratingsOf, ANY_ROLE).starters[1]).toEqual({ ...BACK, playerCode: 3, role: "defensiveFullBack" });
  });

  it("moved by a preset: his role kept where offered, his old slot's first included; his best role where it isn't", () => {
    expect(reshaped(DRAFT, [KEEPER, RIGHT_BACK], PLAYS, ratingsOf).starters[1]).toEqual({ playerCode: 2, ...RIGHT_BACK });
    expect(reshaped(DRAFT, [KEEPER, CENTRE_BACK], PLAYS, ratingsOf).starters[1]).toEqual({ playerCode: 2, ...CENTRE_BACK, role: "ballPlayingDefender" });
  });
});

describe("a swap (spec/05, Moving players; #851)", () => {
  const MIDFIELDER = { playerCode: 5, area: "midfield", lane: "centre" } as const;
  const WITH_ROLES = { starters: [{ ...BACK, role: "defensiveFullBack" }, { ...MIDFIELDER, role: "boxToBox" }], bench: [3, 4] };

  it("of two starters puts each in the other's cell, on its first role", () => {
    expect(swapped(WITH_ROLES, 2, 5, NO_STARS, ANY_ROLE)).toEqual({
      starters: [{ playerCode: 5, area: "defence", lane: "left" }, { playerCode: 2, area: "midfield", lane: "centre" }],
      bench: [3, 4],
    });
  });

  it("of a bench player and a starter puts the starter in the bench player's place in the order", () => {
    expect(swapped(DRAFT, 4, 2, NO_STARS, ANY_ROLE)).toEqual({ starters: [KEEPER, { playerCode: 4, area: "defence", lane: "left" }], bench: [3, 2] });
  });

  it("of two bench players throws: the bench is put in order, not swapped", () => {
    expect(() => swapped(DRAFT, 3, 4, NO_STARS, ANY_ROLE)).toThrow(/both on the bench/);
  });
});
