// Sweeper and libero on the Tactics tab (spec/05 The pitch and Roles; #989; Craig, 4 Nov 2026): a
// preset that leaves fewer than three centre-backs drops a starter on either to his best-star role
// in his new slot, and a back three keeps him on it.

import { describe, expect, it } from "vitest";
import { positionOfSlot } from "../../../../convex/lineup/pitch";
import type { RatingsOf } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { presetCells } from "../../../support/convex/lineup.harness";

const PLAYS = { positionsOf: (playerId: number) => (playerId === 1 ? (["GK"] as const) : (["CB"] as const)) };
const LIBERO_BEST: RatingsOf = () => [
  { area: "defence", role: "libero", stars: 5 },
  { area: "defence", role: "ballPlayingDefender", stars: 4 },
];

/** A keeper, and a back three with its middle man on libero. */
const BACK_THREE = {
  starters: [
    { playerId: 1, area: "goalkeeper", lane: "centre" },
    { playerId: 2, area: "defence", lane: "leftCentre" },
    { playerId: 3, area: "defence", lane: "centre", role: "libero" },
    { playerId: 4, area: "defence", lane: "rightCentre" },
  ] as const,
  bench: [],
};

describe("a libero when the shape changes", () => {
  it("keeps it in another back three", () => {
    const after = reshaped(BACK_THREE, presetCells("5-3-2"), PLAYS, LIBERO_BEST);
    expect(after.starters.find((starter) => starter.playerId === 3)?.role).toBe("libero");
  });

  it("starts on his best centre-back role in a back four", () => {
    const after = reshaped(BACK_THREE, presetCells("4-4-2"), PLAYS, LIBERO_BEST);
    const moved = after.starters.find((starter) => starter.playerId === 3)!;
    expect(positionOfSlot(moved)).toBe("CB");
    expect(moved.role).toBe("ballPlayingDefender");
  });
});
