import { describe, expect, test } from "vitest";
import { moveGameweekOf, shownRows, TOP_ROWS, WHOLE_TABLE_MOST } from "../../../convex/home/glance";

// What league home picks out of the table (spec/12, League home): the rows shown. Which is this
// gameweek is tested beside the next gameweek, in tests/convex/gameweeks/nextGameweek.test.ts.

describe("the rows shown", () => {
  const tableOf = (teams: number) => Array.from({ length: teams }, (_, i) => ({ teamId: `team-${i + 1}` }));
  const positions = (rows: { position: number }[]) => rows.map((row) => row.position);

  test(`up to ${WHOLE_TABLE_MOST} teams, every row, placed`, () => {
    expect(positions(shownRows(tableOf(WHOLE_TABLE_MOST), null))).toEqual(Array.from({ length: WHOLE_TABLE_MOST }, (_, i) => i + 1));
  });

  test(`past ${WHOLE_TABLE_MOST}, the top ${TOP_ROWS} and the manager's row`, () => {
    expect(positions(shownRows(tableOf(WHOLE_TABLE_MOST + 1), "team-8"))).toEqual([1, 2, 3, 4, 5, 8]);
  });

  test("a manager in the top rows adds no row", () => {
    expect(positions(shownRows(tableOf(WHOLE_TABLE_MOST + 1), "team-2"))).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("the gameweek a move was for", () => {
  const deadlines = new Map([[1, 100], [2, 200], [3, 300]]);

  test("the next deadline to come when it was made, null once the last has gone", () => {
    expect([50, 100, 250, 300].map(moveGameweekOf(deadlines))).toEqual([1, 2, 3, null]);
  });

  test("S12.51 S13.16 an unticked gameweek's too, as its deadline still shuts free agency", () => {
    expect(moveGameweekOf(deadlines)(150)).toBe(2);
  });
});
