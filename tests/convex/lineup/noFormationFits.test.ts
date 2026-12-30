import { describe, expect, test } from "vitest";
import { onlyEmptySlots, saveProblems } from "../../../convex/lineup/emptySlots";
import { firstLineup, type FirstLineup, type FirstLineupRules } from "../../../convex/lineup/firstLineup";
import { lineupProblems, NOT_CLASSIC, STARTER_COUNT, type PlayerPositions } from "../../../convex/lineup/lineup";
import { ALL_CELLS, playsCell, sameCell, withinShape, type Cell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { seededRandom } from "../../support/seededDraw";

// A squad no formation fits (spec/05 `S05.49`, `S05.94`; #4793): the gap stands unless a man on the
// bench can go into an empty slot of one of the league's formations, the starters staying where
// they are. A free cell no formation has never counts.

const RULES: FirstLineupRules = { areaLimits: FIRST_RULES.areaLimits, mode: NOT_CLASSIC, presets: FIRST_PRESETS };
/** What the save refuses, less a role: the first lineup holds none yet, and each starter is given
 *  one he may take after (firstLineup.ts). */
const judged = (lineup: FirstLineup, positions: PlayerPositions) =>
  saveProblems(lineup, positions, RULES, RULES.presets).filter(({ kind }) => kind !== "roleNotHis");

/** A squad picked in this order, codes from 1, and its first lineup. */
function drafted(...squad: Position[][]) {
  const positions: PlayerPositions = new Map(squad.map((held, index) => [index + 1, held]));
  const order = squad.map((_, index) => index + 1);
  return { positions, first: firstLineup(order, positions, RULES) };
}

// Ann's: 2 keepers, 3 centre-backs, 2 full-backs, 1 central midfielder, 4 wingers (two also a
// number ten) and 3 strikers, the two strikers up front picked before the winger-tens.
const ann = drafted(["GK"], ["GK"], ["CB"], ["CB"], ["CB"], ["FB"], ["FB"], ["CM"], ["W"], ["W"], ["ST"], ["ST"], ["W", "CAM"], ["W", "CAM"], ["ST"]);
const WINGERS = [9, 10, 13, 14];

describe("a squad no formation fits", () => {
  test("S05.49 Ann's first lineup is ten in the 4-4-2, a winger among the subs", () => {
    expect(ann.first.starters).toHaveLength(STARTER_COUNT - 1);
    expect(ann.first.bench.some((playerCode) => WINGERS.includes(playerCode))).toBe(true);
  });

  test("S05.49 S05.94 Ann's saves as the site gave it", () => {
    expect(judged(ann.first, ann.positions)).toEqual([]);
  });

  test("S05.94 Ann's saves with the bench reversed", () => {
    expect(judged({ ...ann.first, bench: [...ann.first.bench].reverse() }, ann.positions)).toEqual([]);
  });

  test("S05.94 Ann's saves with a winger swapped for the bench winger", () => {
    const benched = ann.first.bench.find((playerCode) => WINGERS.includes(playerCode))!;
    const started = ann.first.starters.find(({ playerCode }) => WINGERS.includes(playerCode))!;
    const swapped = {
      starters: ann.first.starters.map((starter) => (starter === started ? { ...starter, playerCode: benched } : starter)),
      bench: ann.first.bench.map((playerCode) => (playerCode === benched ? started.playerCode : playerCode)),
    };
    expect(judged(swapped, ann.positions)).toEqual([]);
  });

  test("S05.49 S05.94 2 keepers, 4 centre-backs, 3 central midfielders and 3 strikers save", () => {
    const { positions, first } = drafted(["GK"], ["GK"], ["CB"], ["CB"], ["CB"], ["CB"], ["CM"], ["CM"], ["CM"], ["ST"], ["ST"], ["ST"]);
    // The third striker plays behind the other two, so a 4-3-1-2 fits after all (`S06.18`).
    expect(first.starters).toHaveLength(STARTER_COUNT);
    expect(first.starters.filter(({ area }) => area === "attackingMidfield")).toEqual([expect.objectContaining({ lane: "centre" })]);
    expect(judged(first, positions)).toEqual([]);
  });

  test("S05.49 S05.94 with the third striker gone it is ten, and saves", () => {
    const { positions, first } = drafted(["GK"], ["GK"], ["CB"], ["CB"], ["CB"], ["CB"], ["CM"], ["CM"], ["CM"], ["ST"], ["ST"]);
    expect(first.starters).toHaveLength(STARTER_COUNT - 1);
    expect(judged(first, positions)).toEqual([]);
  });

  test("S05.94 is refused with a spare central midfielder for the empty slot", () => {
    const spare = 16;
    const positions = new Map(ann.positions).set(spare, ["CM"]);
    const kinds = judged({ ...ann.first, bench: [...ann.first.bench, spare] }, positions).map(({ kind }) => kind);
    expect(kinds).toEqual(["wrongStarterCount"]);
  });

  test("S05.94 is refused with a spare keeper for an empty goal", () => {
    const keepers = ann.first.starters.filter(({ area }) => area === "goalkeeper").map(({ playerCode }) => playerCode);
    const noKeeper = { starters: ann.first.starters.filter(({ area }) => area !== "goalkeeper"), bench: [...ann.first.bench, ...keepers] };
    expect(judged(noKeeper, ann.positions).map(({ kind }) => kind)).toEqual(["wrongStarterCount", "belowMinimum"]);
  });
});

describe("mixed squads, seeded", () => {
  const SEED = 4793;
  const SQUADS = 400;
  const LABELS: Position[][] = [["GK"], ["CB"], ["FB"], ["CB", "FB"], ["WB"], ["CDM"], ["CM"], ["CDM", "CM"], ["WM"], ["W"], ["W", "CAM"], ["CAM"], ["SS"], ["ST"], ["ST", "SS"]];

  /** A bench man and a free cell he plays that leaves the starters in a formation and every count
   *  standing but for slots still empty; null for none. */
  function nextFill(lineup: FirstLineup, positions: PlayerPositions): FirstLineup | null {
    const free = ALL_CELLS.filter((cell) => !lineup.starters.some((starter) => sameCell(starter, cell)));
    for (const playerCode of lineup.bench) {
      for (const cell of free.filter((each: Cell) => playsCell(positions.get(playerCode) ?? [], each))) {
        const starters = [...lineup.starters, { playerCode, ...cell }];
        if (!FIRST_PRESETS.some(({ cells }) => withinShape(starters, cells))) continue;
        const next = { starters, bench: lineup.bench.filter((code) => code !== playerCode) };
        if (onlyEmptySlots(lineupProblems(next, positions, RULES).filter(({ kind }) => kind !== "roleNotHis"))) return next;
      }
    }
    return null;
  }

  test("S05.49 S05.94 the first lineup saves when no sub fits a slot left open, and some lineup always saves", () => {
    const random = seededRandom(SEED);
    let shortSquads = 0;
    for (let squad = 0; squad < SQUADS; squad += 1) {
      const size = random.between(14, 18);
      const labels = [["GK"], ["GK"], ...Array.from({ length: size - 2 }, () => random.oneOf(LABELS.slice(1)))] as Position[][];
      const { positions, first } = drafted(...labels);
      if (first.starters.length === STARTER_COUNT) continue;
      shortSquads += 1;
      // Each empty slot of a formation the starters stand in where they are.
      const open = FIRST_PRESETS.filter(({ cells }) => withinShape(first.starters, cells))
        .flatMap(({ cells }) => cells)
        .filter((cell) => !first.starters.some((starter) => sameCell(starter, cell)));
      const fitsOpen = first.bench.some((playerCode) => open.some((cell) => playsCell(positions.get(playerCode) ?? [], cell)));
      if (!fitsOpen) expect(judged(first, positions), `squad ${squad}`).toEqual([]);
      let lineup = first;
      for (let next = nextFill(lineup, positions); next !== null; next = nextFill(lineup, positions)) lineup = next;
      expect(judged(lineup, positions), `squad ${squad}`).toEqual([]);
    }
    expect(shortSquads).toBeGreaterThan(0);
  });
});
