// Sweeper and libero on the Tactics tab (spec/05 The pitch and Roles; #989; Craig, 4 Nov 2026): a
// preset that leaves fewer than three centre-backs drops a starter on either to his best-star role
// in his new slot, and a back three keeps him on it.

import { describe, expect, it } from "vitest";
import { positionOfSlot } from "../../../../convex/lineup/pitch";
import type { RatingsOf } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { onClassicFormation } from "../../../../src/myTeam/tactics/classicFormationLineup";
import { quickPick } from "../../../../src/myTeam/tactics/quickPick";
import { FIRST_CLASSIC_FORMATIONS } from "../../../../convex/lineup/classicFormations";
import { presetCells } from "../../../support/convex/lineup.harness";

const PLAYS = { positionsOf: (playerCode: number) => (playerCode === 1 ? (["GK"] as const) : (["CB"] as const)) };
const LIBERO_BEST: RatingsOf = () => [
  { area: "defence", role: "libero", stars: 5 },
  { area: "defence", role: "ballPlayingDefender", stars: 4 },
];

/** A keeper, and a back three with its middle man on libero. */
const BACK_THREE = {
  starters: [
    { playerCode: 1, area: "goalkeeper", lane: "centre" },
    { playerCode: 2, area: "defence", lane: "leftCentre" },
    { playerCode: 3, area: "defence", lane: "centre", role: "libero" },
    { playerCode: 4, area: "defence", lane: "rightCentre" },
  ] as const,
  bench: [],
};

describe("a libero when the shape changes", () => {
  it("keeps it in another back three", () => {
    const after = reshaped(BACK_THREE, presetCells("5-3-2"), PLAYS, LIBERO_BEST);
    expect(after.starters.find((starter) => starter.playerCode === 3)?.role).toBe("libero");
  });

  it("starts on his best centre-back role in a back four", () => {
    const withAPlace = { ...BACK_THREE, starters: BACK_THREE.starters.filter(({ playerCode }) => playerCode !== 4) };
    const after = reshaped(withAPlace, presetCells("4-4-2"), PLAYS, LIBERO_BEST);
    const moved = after.starters.find((starter) => starter.playerCode === 3)!;
    expect(positionOfSlot(moved)).toBe("CB");
    expect(moved.role).toBe("ballPlayingDefender");
  });
});

// #2242: seeds 57, 30, 8 and 18 of reshapers.rules.test.ts. A squad with two centre-backs can't fill
// a back three's third cell, so its lineup stands with two, and the save's check refuses a libero
// there (lineup.ts noBackThree): each reshaper judges the role by the cells the lineup stands in.
describe("a libero when the squad can't fill the back three", () => {
  const TWO_CENTRE_BACKS = { starters: BACK_THREE.starters.slice(0, 3), bench: [] };
  const onLibero = (starters: readonly { role?: string }[]) => starters.filter(({ role }) => role === "libero");

  it("is given none by a preset with three centre-backs", () => {
    const after = reshaped(TWO_CENTRE_BACKS, presetCells("3-5-2"), PLAYS, LIBERO_BEST);
    expect(after.starters.filter((starter) => positionOfSlot(starter) === "CB")).toHaveLength(2);
    expect(onLibero(after.starters)).toEqual([]);
  });

  it("is given none by a classic formation whose slot sets it", () => {
    const conte = FIRST_CLASSIC_FORMATIONS.find(({ name }) => name === "Conte's Chelsea")!;
    expect(onLibero(onClassicFormation(TWO_CENTRE_BACKS, conte, PLAYS, LIBERO_BEST).starters)).toEqual([]);
  });

  it("is given none by Quick Pick", () => {
    const squad = [1, 2, 3].map((playerCode) => ({ playerCode, positions: [...PLAYS.positionsOf(playerCode)], stars: [...LIBERO_BEST(playerCode)], availability: null, unheld: false, gone: false, notPlaying: false }));
    const bench = { starters: [], bench: [1, 2, 3] };
    expect(onLibero(quickPick(bench, presetCells("3-5-2"), squad).starters)).toEqual([]);
  });
});
