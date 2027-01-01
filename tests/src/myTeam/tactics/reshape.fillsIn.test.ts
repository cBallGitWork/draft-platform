// A change of formation keeps a central midfielder on by filling him in at DM or AM (spec/06
// `S06.19`; Craig, 1 Jan 2027: "we need to avoid the formation changing leading to a player being
// benched").

import { describe, expect, it } from "vitest";
import { positionOfSlot } from "../../../../convex/lineup/pitch";
import { STARTER_COUNT } from "../../../../convex/lineup/lineup";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { presetCells } from "../../../support/convex/lineup.harness";

describe("S06.19 a central midfielder when the new shape has no midfield row", () => {
  it.each(["4-4-2", "4-3-3", "4-5-1"])("%s to 4-2-3-1 starts all eleven", (from) => {
    const starters = presetCells(from).map((cell, index) => ({ playerCode: index + 1, ...cell }));
    // Each man's only position is his slot's own: a wide midfielder, a central one, a forward.
    const after = reshaped({ starters, bench: [] }, presetCells("4-2-3-1"), { positionsOf: (playerCode) => [positionOfSlot(starters[playerCode - 1])] }, () => []);
    expect(after.bench).toEqual([]);
    expect(after.starters).toHaveLength(STARTER_COUNT);
    expect(after.starters.map(positionOfSlot)).toContain("CDM");
  });
});
