// The points a man's stat line doesn't hold (spec/10 S10.9): his panel's rows make his total.

import { expect, test } from "vitest";
import { MATCH_STAT_KEYS, statPointsOf } from "../../../convex/match/matchStatLine";
import { otherPointsOf } from "../../../convex/match/otherPoints";
import { categoryName } from "../../../convex/scoring/categories";
import { INTERCEPTIONS } from "../../../convex/scoring/statKeys";
import type { MatchPoints } from "../../../convex/scoring/scoring";
import { roleName } from "../../../convex/lineup/roles";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { ANN } from "../../support/convex/leagues.harness";
import { matchAs, matchLeague } from "../../support/convex/matchPage.harness";

const why = { actions: 1, value: { shape: "perAction", points: 1 }, pricedBy: { by: "all" }, cut: null } as const;
const POINTS: MatchPoints = {
  total: 9,
  categories: [
    { stat: MATCH_STAT_KEYS.goals, points: 5, why },
    { stat: INTERCEPTIONS, points: 1, why },
  ],
  role: { role: "poacher", points: 2, sides: [] },
  instructions: [{ instruction: "pressHigh", points: 1, lines: [] }],
};
const FROM = { overridden: false, instructions: [], ownStats: undefined };
const sumOf = (points: MatchPoints, from: Parameters<typeof otherPointsOf>[1]) =>
  Object.values(statPointsOf(points.categories)!).reduce((sum, each) => sum + each, 0) + otherPointsOf(points, from).reduce((sum, each) => sum + each.points, 0);

test("S10.9 his other stats, his role and his instructions each get a line, and with his stat line make his total", () => {
  expect(otherPointsOf(POINTS, FROM)).toEqual([
    { from: "stat", name: categoryName(INTERCEPTIONS, undefined), points: 1 },
    { from: "role", name: roleName("poacher"), points: 2 },
    { from: "instruction", name: "pressHigh", points: 1 },
  ]);
  expect(sumOf(POINTS, FROM)).toBe(POINTS.total);
});

test("S10.9 an override stands in place of his role's and instructions' lines, and the rows still make his total", () => {
  const overridden = { ...POINTS, total: 3 };
  expect(otherPointsOf(overridden, { ...FROM, overridden: true }).at(-1)).toEqual({ from: "override", name: "", points: -3 });
  expect(sumOf(overridden, { ...FROM, overridden: true })).toBe(3);
});

test("S10.9 nothing is told while his points aren't worked out", () => {
  expect(otherPointsOf({ ...POINTS, total: null }, FROM)).toEqual([]);
});

test("S10.9 at full time every man's rows make his total", async () => {
  const league = await matchLeague();
  await fullTimeRecords(league);
  const priced = (await matchAs(league, ANN))!.men.filter(({ points, statPoints }) => points !== null && statPoints !== null);
  expect(priced.length).toBeGreaterThan(0);
  for (const { points, statPoints, otherPoints } of priced) {
    expect(Object.values(statPoints!).reduce((sum, each) => sum + each, 0) + otherPoints.reduce((sum, each) => sum + each.points, 0)).toBe(points);
  }
});
