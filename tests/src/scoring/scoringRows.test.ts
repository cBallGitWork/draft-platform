// A scoring set as the Table page's Scoring tab lists it (src/scoring/scoringRows.ts; spec/12
// S12.19, spec/14): a row for each thing a player can score by, worth what the scorer gives.

import { describe, expect, it } from "vitest";
import { AREA_OF_POSITION, AREAS, SLOT_POSITIONS } from "../../../convex/lineup/pitch";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { ASSISTS, GOALS, SAVES } from "../../../convex/scoring/statKeys";
import type { Rule, Scoring } from "../../../src/scoring/editing";
import { scoringRows, type ScoringRow } from "../../../src/scoring/scoringRows";
import { statColumns, statNames } from "../../../src/shared/words";
import { LIMITED_BANDS } from "../../support/src/scoring.harness";

const rowsOf = (...rules: Rule[]) => scoringRows({ ...FIRST_SCORING, rules } as Scoring);
/** What a row is worth in each area, back to front: a list where its positions differ. */
const worth = (row: ScoringRow) => row.columns.map((column) => ("points" in column ? column.points : column.positions.map(({ points }) => points)));
const byPosition = <Value,>(of: (position: (typeof SLOT_POSITIONS)[number]) => Value) => ({
  byPosition: Object.fromEntries(SLOT_POSITIONS.map((position) => [position, of(position)])) as Record<(typeof SLOT_POSITIONS)[number], Value>,
});

describe("the rows", () => {
  it("S12.19: list the first set in the picture's order, minutes a row a band and highest first", () => {
    expect(scoringRows(FIRST_SCORING).map(({ name, count }) => [name, count])).toEqual([
      ["Goals", { kind: "each" }],
      ["Assists", { kind: "each" }],
      [statColumns.cleanSheets.long, { kind: "each" }],
      ["Minutes", { kind: "band", from: 60, to: null }],
      ["Minutes", { kind: "band", from: 1, to: 59 }],
      ["Saves", { kind: "every", every: 3 }],
      ["Penalties saved", { kind: "each" }],
      ["Penalties missed", { kind: "each" }],
      [statNames.goalsConceded, { kind: "every", every: 2 }],
      [statColumns.yellowCards.long, { kind: "each" }],
      [statColumns.redCards.long, { kind: "each" }],
      ["Own goals", { kind: "each" }],
    ]);
  });

  it("put a stat the picture has none of last, and give every row its own key", () => {
    const rows = scoringRows({ ...FIRST_SCORING, rules: [LIMITED_BANDS, ...FIRST_SCORING.rules] } as Scoring);
    expect(rows.slice(-2).map(({ count }) => count)).toEqual([
      { kind: "band", from: 12, to: null },
      { kind: "band", from: 10, to: 11 },
    ]);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
  });

  it("give each area its points, an area that reaches none of its bands nothing", () => {
    const [twelve, ten] = rowsOf(LIMITED_BANDS);
    expect(worth(twelve)).toEqual([0, 2, 2, 2, 2, 2]);
    expect(worth(ten)).toEqual([0, 2, 0, 0, 0, 0]);
    expect(twelve.terms).toEqual({ minutes: [], most: [2], least: [] });
  });

  it("add up the bands reached when they stack, and take only the highest when they don't", () => {
    const bands = [{ atLeast: 1, points: 1 }, { atLeast: 60, points: 2 }];
    const minutes = (stack: boolean) => rowsOf({ shape: "bands", stat: "minutes", stack, values: { all: bands } }).map((row) => worth(row)[0]);
    expect(minutes(true)).toEqual([3, 1]);
    expect(minutes(false)).toEqual([2, 1]);
  });

  it("keep an area's positions apart where the set prices them apart", () => {
    const [goals] = rowsOf({ shape: "perAction", stat: GOALS, values: byPosition((position) => (position === "WB" ? 6 : 5)) });
    expect(goals.columns[AREAS.indexOf("defensiveMidfield")]).toEqual({
      column: "defensiveMidfield",
      positions: SLOT_POSITIONS.filter((position) => AREA_OF_POSITION[position] === "defensiveMidfield").map((position) => ({ position, points: position === "WB" ? 6 : 5 })),
    });
    expect(goals.columns[AREAS.indexOf("midfield")]).toEqual({ column: "midfield", points: 5 });
  });

  it("S22.13 S22.19 list classic's set by its five positions, each at its own row, defcon among them", () => {
    const rows = scoringRows(CLASSIC_SCORING, true);
    const row = (name: string, every?: number) => rows.find((each) => each.name === name && (every === undefined || (each.count.kind === "every" && each.count.every === every)))!;
    expect(rows[0].columns.map(({ column }) => column)).toEqual(["GK", "DEF", "CM", "AM", "FWD"]);
    expect(worth(row("Goals"))).toEqual([5, 5, 5, 5, 4]);
    expect(worth(row("Saves"))).toEqual([1, 0, 0, 0, 0]);
    expect(worth(row("Midfield stat", 4))).toEqual([0, 0, 1, 0, 0]);
    expect(worth(row("Midfield stat", 5))).toEqual([0, 0, 0, 1, 0]);
    expect(worth(row("Defender stat", 4))).toEqual([0, 1, 0, 0, 0]);
  });

  it("have a row for each count a stat is priced at, leaving out one that scores nothing", () => {
    const rows = rowsOf({ shape: "perCount", stat: SAVES, values: byPosition((position) => (position === "GK" ? { every: 3, points: 1 } : position === "ST" ? { every: 2, points: 1 } : { every: 9, points: 0 })) });
    expect(rows.map((row) => [row.count, worth(row)])).toEqual([
      [{ kind: "every", every: 2 }, [0, 0, 0, 0, 0, 1]],
      [{ kind: "every", every: 3 }, [1, 0, 0, 0, 0, 0]],
    ]);
  });

  it("still list a stat worth nothing anywhere", () => {
    const [none] = rowsOf({ shape: "perCount", stat: SAVES, values: { all: { every: 3, points: 0 } } });
    expect(worth(none)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("read the minutes and limits only of the positions that score by it", () => {
    const [assists] = rowsOf({
      shape: "perAction",
      stat: ASSISTS,
      values: byPosition((position) => (position === "GK" ? 0 : 3)),
      minMinutes: byPosition((position) => (position === "GK" ? 90 : 60)),
      limit: { all: { max: 9, min: null } },
    });
    expect(assists.terms).toEqual({ minutes: [60], most: [9], least: [] });
  });
});
