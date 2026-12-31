import { describe, expect, test } from "vitest";
import { positionsShort } from "../../../convex/draft/fieldsEleven";
import { cellsOf, type Cell } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import type { Position } from "../../../convex/positions/positionTables";

// Once every minimum is met, the draft room's "You still need" names the positions the squad lacks
// to field eleven, in the formation it is nearest to filling, the league's first on a tie (spec/04,
// The draft room; Craig, 31 Dec 2026: "Yes, save and build"; S04.76).

const many = (count: number, position: Position) => Array.from({ length: count }, () => ({ positions: [position] }));
const formations = FIRST_PRESETS.map(({ cells }) => cells);
/** The playtest's squads: the minimums met with one central midfielder and four wingers. */
const ONE_CENTRAL = [...many(2, "GK"), ...many(3, "CB"), ...many(2, "FB"), ...many(1, "CM"), ...many(4, "W"), ...many(3, "ST")];

describe("what the squad lacks for eleven (S04.76)", () => {
  test("S04.76: a squad one central midfielder short of its nearest formation needs a central midfielder", () => {
    expect(positionsShort(ONE_CENTRAL, formations)).toEqual([{ position: "CM", count: 1 }]);
  });

  test("S04.76: two formations equally near: the league's first is named", () => {
    const keeperAndBack: Cell[] = [...cellsOf("goalkeeper", ["centre"]), ...cellsOf("defence", ["centre"])];
    const withMidfielder = [...keeperAndBack, ...cellsOf("midfield", ["centre"])];
    const withStriker = [...keeperAndBack, ...cellsOf("attack", ["centre"])];
    const squad = [...many(1, "GK"), ...many(1, "CB")];
    expect(positionsShort(squad, [withMidfielder, withStriker])).toEqual([{ position: "CM", count: 1 }]);
    expect(positionsShort(squad, [withStriker, withMidfielder])).toEqual([{ position: "ST", count: 1 }]);
  });

  test("S04.76: it counts each position it lacks, back to front", () => {
    const squad = [...many(1, "GK"), ...many(1, "CB")];
    const cells: Cell[] = [...cellsOf("goalkeeper", ["centre"]), ...cellsOf("defence", ["leftCentre", "centre", "rightCentre"]), ...cellsOf("attack", ["centre"])];
    expect(positionsShort(squad, [cells])).toEqual([
      { position: "CB", count: 2 },
      { position: "ST", count: 1 },
    ]);
  });

  test("S04.76: it goes once the squad can field eleven, and a classic league has no formations", () => {
    expect(positionsShort([...ONE_CENTRAL, ...many(1, "CM")], formations)).toEqual([]);
    expect(positionsShort(ONE_CENTRAL, [])).toEqual([]);
  });
});
