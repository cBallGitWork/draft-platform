// A change of formation and a man's own position (spec/05 `S05.89`): one whose slot the new shape
// keeps stays in it, unless moving him is the only way to start as many men (#4204).

import { describe, expect, it } from "vitest";
import type { Cell } from "../../../../convex/lineup/pitch";
import { FIRST_PRESETS } from "../../../../convex/lineup/presets";
import type { Position } from "../../../../convex/positions/positionTables";
import type { RatingsOf } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

/** No stars: everyone dropped starts on the slot's first role. */
const NO_STARS: RatingsOf = () => [];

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

  it("S05.89 a 5-3-2 pressed to 4-5-1 by best fit keeps Van Dijk at right centre-back and starts all eleven (#4204)", () => {
    const shape = (name: string) => FIRST_PRESETS.find((preset) => preset.name === name)!.cells;
    const [KEEPER_CODE, KERKEZ, GUEHI, KONATE, VAN_DIJK, FRIMPONG, MID_LEFT, MID_CENTRE, MID_RIGHT, STRIKER_LEFT, STRIKER_RIGHT] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const positions: Record<number, Position[]> = {
      [KEEPER_CODE]: ["GK"], [KERKEZ]: ["WB"], [GUEHI]: ["CB"], [KONATE]: ["CB"], [VAN_DIJK]: ["CB"], [FRIMPONG]: ["WB"],
      [MID_LEFT]: ["CM"], [MID_CENTRE]: ["CM"], [MID_RIGHT]: ["CM"], [STRIKER_LEFT]: ["ST"], [STRIKER_RIGHT]: ["ST"],
    };
    const at = (playerCode: number, area: Cell["area"], lane: Cell["lane"]) => ({ playerCode, area, lane });
    const fiveThreeTwo = {
      starters: [
        { playerCode: KEEPER_CODE, ...KEEPER_CELL },
        at(KERKEZ, "defence", "left"), at(GUEHI, "defence", "leftCentre"), at(KONATE, "defence", "centre"), at(VAN_DIJK, "defence", "rightCentre"), at(FRIMPONG, "defence", "right"),
        at(MID_LEFT, "midfield", "leftCentre"), at(MID_CENTRE, "midfield", "centre"), at(MID_RIGHT, "midfield", "rightCentre"),
        at(STRIKER_LEFT, "attack", "leftCentre"), at(STRIKER_RIGHT, "attack", "rightCentre"),
      ],
      bench: [],
    };
    expect(fiveThreeTwo.starters.every((starter) => shape("5-3-2").some((cell) => cell.area === starter.area && cell.lane === starter.lane))).toBe(true);
    const after = reshaped(fiveThreeTwo, shape("4-5-1"), { positionsOf: (playerCode) => positions[playerCode] }, NO_STARS);
    const cellOf = (playerCode: number) => after.starters.find((starter) => starter.playerCode === playerCode);
    expect(cellOf(VAN_DIJK)).toMatchObject({ area: "defence", lane: "rightCentre" });
    // The second striker goes out wide, out of position, rather than to the bench (`S05.102`).
    expect(after.starters).toHaveLength(11);
    // Konaté's slot has gone, so he goes to left-back and Kerkez moves up; nobody else moves.
    expect(cellOf(KONATE)).toMatchObject({ area: "defence", lane: "left" });
    expect(cellOf(KERKEZ)).toMatchObject({ area: "midfield", lane: "left" });
    for (const [playerCode, area, lane] of [[GUEHI, "defence", "leftCentre"], [FRIMPONG, "defence", "right"], [MID_LEFT, "midfield", "leftCentre"], [MID_CENTRE, "midfield", "centre"], [MID_RIGHT, "midfield", "rightCentre"]] as const) {
      expect(cellOf(playerCode)).toMatchObject({ area, lane });
    }
  });
});
