import { describe, expect, test } from "vitest";
import { firstLineup, openSlotFor } from "../../../convex/lineup/firstLineup";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { heldCell, type Cell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { openLimits } from "../../support/convex/lineup.harness";
import { seededRandom } from "../../support/seededDraw";

// Over many made-up squads, a lineup saved mid-draft and drafted on to the end (spec/05 `S05.49`;
// #4495): each pick after the save takes a slot in the first formation, the one she stands in or
// the league's in order, with room for him (`openSlotFor`), as draftPickLineup.ts places him.

const SQUADS = 2000;
const SHAPE = [
  ...Array<Position[]>(2).fill(["GK"]),
  ...Array<Position[]>(5).fill(["CB", "FB"]),
  ...Array<Position[]>(5).fill(["CM", "CDM", "W", "WM"]),
  ...Array<Position[]>(3).fill(["ST", "CAM"]),
];

/** A fifteen-man squad of two keepers, five defenders, five midfielders and three forwards, each
 *  his one position, in a drawn pick order. */
function drawnSquad(random: ReturnType<typeof seededRandom>): { order: number[]; positions: Map<number, Position[]> } {
  const positions = new Map(SHAPE.map((choices, index) => [index + 1, [random.oneOf(choices)]]));
  const order = [...positions.keys()];
  for (let index = order.length - 1; index > 0; index--) {
    const other = random.between(0, index);
    [order[index], order[other]] = [order[other], order[index]];
  }
  return { order, positions };
}

describe("picks after a mid-draft save, over many squads (S05.49, #4495)", () => {
  test("S05.49 a slot stays empty only when no formation the placed men fit has one a benched pick plays, and never more than eleven start", () => {
    const random = seededRandom(4495);
    const wrong: string[] = [];
    for (let run = 0; run < SQUADS; run++) {
      const { order, positions } = drawnSquad(random);
      const savedAfter = random.between(2, 8);
      const saved = firstLineup(order.slice(0, savedAfter), positions, { presets: FIRST_PRESETS, ...openLimits() });
      const placed: Cell[] = saved.starters.map(heldCell);
      const shapes = [placed.slice(), ...FIRST_PRESETS.map(({ cells }) => cells)];
      const benched: number[] = [];
      for (const playerCode of order.slice(savedAfter)) {
        const cell = openSlotFor(positions.get(playerCode)!, placed, shapes);
        if (cell === null) benched.push(playerCode);
        else placed.push(cell);
      }
      const drawn = `${order.map((code) => positions.get(code)![0]).join(",")} saved after ${savedAfter}`;
      if (placed.length > STARTER_COUNT) wrong.push(`${drawn}: ${placed.length} start`);
      const couldStart = benched.filter((playerCode) => openSlotFor(positions.get(playerCode)!, placed, shapes) !== null);
      if (couldStart.length > 0) wrong.push(`${drawn}: ${couldStart.length} benched with a slot open`);
    }
    expect(wrong).toEqual([]);
  });
});
