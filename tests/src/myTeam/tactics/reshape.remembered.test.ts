// A change of formation giving a man back the role a manager picked for him (spec/05 `S05.85`,
// #3823): once his slot offers it again, he gets it back; until then he starts as `S05.44` says.

import { describe, expect, it } from "vitest";
import type { Cell } from "../../../../convex/lineup/pitch";
import type { Position } from "../../../../convex/positions/positionTables";
import type { EditedLineup, RatingsOf } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

const IN_GOAL = { playerCode: 1, ...KEEPER_CELL } as const;
const MIDFIELDER = 3;
const POSITIONS: Record<number, Position[]> = { 1: ["GK"], [MIDFIELDER]: ["CM", "WM"] };
const PLAYS = { positionsOf: (playerCode: number) => POSITIONS[playerCode] ?? [] };
/** No stars: everyone dropped starts on the slot's first role. */
const NO_STARS: RatingsOf = () => [];
// Centre midfield offers the ball-winner; wide midfield doesn't.
const CENTRE: Cell = { area: "midfield", lane: "centre" };
const WIDE: Cell = { area: "midfield", lane: "left" };
const INSIDE: Cell = { area: "midfield", lane: "leftCentre" };
const shapeOf = (cell: Cell) => [KEEPER_CELL, cell];
const midfielderIn = (lineup: EditedLineup) => lineup.starters.find(({ playerCode }) => playerCode === MIDFIELDER);
const BALL_WINNER: EditedLineup = { starters: [IN_GOAL, { playerCode: MIDFIELDER, ...CENTRE, role: "ballWinner" }], bench: [] };
const REMEMBERED = new Map([[MIDFIELDER, "ballWinner"]]);

describe("a change of formation with a man out", () => {
  const INJURED = 4;
  const FIT = 5;
  const squad = (positions: Record<number, Position[]>) => ({ positionsOf: (playerCode: number) => positions[playerCode] ?? [], isOut: (playerCode: number) => playerCode === INJURED });
  const benched = { starters: [IN_GOAL], bench: [INJURED, FIT] };
  const cameOn = (lineup: EditedLineup) => lineup.starters.map(({ playerCode }) => playerCode).filter((code) => code !== IN_GOAL.playerCode);

  it("S05.90 brings on the fit man behind him in the bench order, even out of his own position", () => {
    const shaped = reshaped(benched, shapeOf(WIDE), squad({ 1: ["GK"], [INJURED]: ["WM"], [FIT]: ["CM", "WM"] }), NO_STARS);
    expect(cameOn(shaped)).toEqual([FIT]);
    expect(shaped.bench).toEqual([INJURED]);
  });

  it("S05.90 brings him on where no fit man can stand, so no slot is left empty", () => {
    expect(cameOn(reshaped(benched, shapeOf(WIDE), squad({ 1: ["GK"], [INJURED]: ["WM"], [FIT]: ["ST"] }), NO_STARS))).toEqual([INJURED]);
  });
});

describe("a change of formation and back", () => {
  it("S05.85 gives a man back the role picked for him once his slot offers it again", () => {
    const wide = reshaped(BALL_WINNER, shapeOf(WIDE), PLAYS, NO_STARS, REMEMBERED);
    // S05.44: a slot that doesn't offer it starts him on his best-star role, the slot's first here.
    expect(midfielderIn(wide)).toEqual({ playerCode: MIDFIELDER, ...WIDE });
    expect(midfielderIn(reshaped(wide, shapeOf(CENTRE), PLAYS, NO_STARS, REMEMBERED))).toEqual({ playerCode: MIDFIELDER, ...CENTRE, role: "ballWinner" });
  });

  it("S05.85 leaves him on the role he plays where nothing is remembered for him", () => {
    const wide = reshaped(BALL_WINNER, shapeOf(WIDE), PLAYS, NO_STARS);
    expect(midfielderIn(reshaped(wide, shapeOf(CENTRE), PLAYS, NO_STARS))).toEqual({ playerCode: MIDFIELDER, ...CENTRE });
  });

  it("S05.85 keeps a man on his role where every slot he moves to offers it, as before", () => {
    expect(midfielderIn(reshaped(BALL_WINNER, shapeOf(INSIDE), PLAYS, NO_STARS, REMEMBERED))).toEqual({ playerCode: MIDFIELDER, ...INSIDE, role: "ballWinner" });
    expect(midfielderIn(reshaped(BALL_WINNER, shapeOf(INSIDE), PLAYS, NO_STARS))).toEqual({ playerCode: MIDFIELDER, ...INSIDE, role: "ballWinner" });
  });

  it("S05.85 keeps the role he plays where his slot doesn't offer the one remembered", () => {
    const wide = { starters: [IN_GOAL, { playerCode: MIDFIELDER, ...WIDE, role: "defensiveWinger" }], bench: [] };
    const otherWing: Cell = { area: "midfield", lane: "right" };
    expect(midfielderIn(reshaped(wide, shapeOf(otherWing), PLAYS, NO_STARS, REMEMBERED))).toEqual({ playerCode: MIDFIELDER, ...otherWing, role: "defensiveWinger" });
  });
});
