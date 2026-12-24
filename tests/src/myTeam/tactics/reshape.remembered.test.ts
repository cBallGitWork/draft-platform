// A change of formation giving a man back the role a manager picked for him (spec/05 `S05.82`,
// #3823): once his slot offers it again, he gets it back; until then he starts as `S05.44` says.

import { describe, expect, it } from "vitest";
import type { Cell } from "../../../../convex/lineup/pitch";
import type { Position } from "../../../../convex/positions/positionTables";
import type { EditedLineup, RatingsOf } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

const KEEPER = { playerCode: 1, ...KEEPER_CELL } as const;
const RICE = 3;
const POSITIONS: Record<number, Position[]> = { 1: ["GK"], [RICE]: ["CM", "WM"] };
const PLAYS = { positionsOf: (playerCode: number) => POSITIONS[playerCode] ?? [] };
/** No stars: everyone dropped starts on the slot's first role. */
const NO_STARS: RatingsOf = () => [];
// Centre midfield offers the ball-winner; wide midfield doesn't.
const CENTRE: Cell = { area: "midfield", lane: "centre" };
const WIDE: Cell = { area: "midfield", lane: "left" };
const INSIDE: Cell = { area: "midfield", lane: "leftCentre" };
const shapeOf = (cell: Cell) => [KEEPER_CELL, cell];
const riceIn = (lineup: EditedLineup) => lineup.starters.find(({ playerCode }) => playerCode === RICE);
const BALL_WINNER: EditedLineup = { starters: [KEEPER, { playerCode: RICE, ...CENTRE, role: "ballWinner" }], bench: [] };
const REMEMBERED = new Map([[RICE, "ballWinner"]]);

describe("a change of formation and back", () => {
  it("S05.82 gives a man back the role picked for him once his slot offers it again", () => {
    const wide = reshaped(BALL_WINNER, shapeOf(WIDE), PLAYS, NO_STARS, REMEMBERED);
    // S05.44: a slot that doesn't offer it starts him on his best-star role, the slot's first here.
    expect(riceIn(wide)).toEqual({ playerCode: RICE, ...WIDE });
    expect(riceIn(reshaped(wide, shapeOf(CENTRE), PLAYS, NO_STARS, REMEMBERED))).toEqual({ playerCode: RICE, ...CENTRE, role: "ballWinner" });
  });

  it("S05.82 leaves him on the role he plays where nothing is remembered for him", () => {
    const wide = reshaped(BALL_WINNER, shapeOf(WIDE), PLAYS, NO_STARS);
    expect(riceIn(reshaped(wide, shapeOf(CENTRE), PLAYS, NO_STARS))).toEqual({ playerCode: RICE, ...CENTRE });
  });

  it("S05.82 keeps a man on his role where every slot he moves to offers it, as before", () => {
    expect(riceIn(reshaped(BALL_WINNER, shapeOf(INSIDE), PLAYS, NO_STARS, REMEMBERED))).toEqual({ playerCode: RICE, ...INSIDE, role: "ballWinner" });
    expect(riceIn(reshaped(BALL_WINNER, shapeOf(INSIDE), PLAYS, NO_STARS))).toEqual({ playerCode: RICE, ...INSIDE, role: "ballWinner" });
  });

  it("S05.82 keeps the role he plays where his slot doesn't offer the one remembered", () => {
    const wide = { starters: [KEEPER, { playerCode: RICE, ...WIDE, role: "defensiveWinger" }], bench: [] };
    expect(riceIn(reshaped(wide, shapeOf({ area: "midfield", lane: "right" }), PLAYS, NO_STARS, REMEMBERED))).toEqual({
      playerCode: RICE,
      area: "midfield",
      lane: "right",
      role: "defensiveWinger",
    });
  });
});
