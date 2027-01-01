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

// A man ticks off his own position before one he only fills in at, as the first line-up places him
// (S05.89): a centre-back leaves the full-backs still wanted (Craig, 1 Jan 2027: "Yep keep building";
// S04.82).
describe("what the squad lacks, each man in his own position first (S04.82)", () => {
  const fourFourTwo = [FIRST_PRESETS.find(({ name }) => name === "4-4-2")!.cells];
  const of = (wanted: readonly string[], squad: { positions: readonly Position[] }[]) =>
    positionsShort(squad, fourFourTwo).filter(({ position }) => wanted.includes(position));

  test("S04.82: one centre-back leaves two full-backs and one centre-back for a 4-4-2", () => {
    expect(of(["FB", "CB"], many(1, "CB"))).toEqual([
      { position: "FB", count: 2 },
      { position: "CB", count: 1 },
    ]);
  });

  test("S04.82: one central midfielder leaves two wide midfielders and one central midfielder", () => {
    expect(of(["WM", "CM"], many(1, "CM"))).toEqual([
      { position: "WM", count: 2 },
      { position: "CM", count: 1 },
    ]);
  });

  test("S04.82: three centre-backs fill both centre-back slots and one full-back", () => {
    expect(of(["FB", "CB"], many(3, "CB"))).toEqual([{ position: "FB", count: 1 }]);
  });
});
