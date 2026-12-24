import { expect, test } from "vitest";
import { HULL_EVERTON, mergedHullEverton, withHullEvertonLive, withNoStatsOf } from "../../support/convex/matchStats.harness";
import { isMatchComplete, isWhole, lockTime, statChanges, statValue } from "../../../convex/stats/matchRecords";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { HOUR_MS } from "../../../convex/shared/time";

const records = mergedHullEverton();
const recordOf = (code: number, from = records) => from.find((record) => record.playerCode === code)!;

// S07.4
test("every man either sheet names has a record, keyed on his and the match's ids", () => {
  expect(records).toHaveLength(40);
  expect(records.every((record) => record.fixtureCode === HULL_EVERTON)).toBe(true);
  expect(new Set(records.map((record) => record.playerCode)).size).toBe(40);
});

test("a man's record holds the stats Sportmonks sent of him, under the names the site keeps them by", () => {
  expect(recordOf(FULL_STATS.belloumi.code).stats).toMatchObject({ goals_scored: 1, minutes: 26, won_contest: 3, total_sub_on: 1 });
  expect(recordOf(FULL_STATS.grealish.code).stats.minutes).toBe(85);
});

// S07.4
test("an unused substitute is stored as not having played, his record whole and every stat 0", () => {
  const phillips = recordOf(FULL_STATS.phillips.code);
  expect(phillips).toMatchObject({ started: false, played: false });
  expect(statValue(phillips, "minutes")).toBe(0);
  expect(recordOf(FULL_STATS.belloumi.code)).toMatchObject({ started: false, played: true });
  expect(recordOf(FULL_STATS.coyle.code)).toMatchObject({ started: true, played: true });
});

test("a record whose stats have not been sent yet shows every stat as — while the match is played", () => {
  const coyle = recordOf(FULL_STATS.coyle.code, mergedHullEverton(withHullEvertonLive(withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code))));
  expect(coyle.arrived).toBe(false);
  expect(isWhole(coyle)).toBe(false);
  expect(statValue(coyle, "minutes")).toBeNull();
  expect(statValue(coyle, "won_tackle")).toBeNull();
});

test("once a record is whole, a stat it leaves out is 0", () => {
  const coyle = recordOf(FULL_STATS.coyle.code);
  expect(coyle.stats).not.toHaveProperty("aerial_won");
  expect(statValue(coyle, "aerial_won")).toBe(0);
  expect(statValue(coyle, "won_tackle")).toBe(1);
});

test("a match is complete only once every man who played has his whole record", () => {
  expect(isMatchComplete(records)).toBe(true);
  expect(isMatchComplete(mergedHullEverton(withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code)))).toBe(false);
  // No substitution brought him on, which already says he never played.
  expect(isMatchComplete(mergedHullEverton(withNoStatsOf(recordedGw6(), FULL_STATS.phillips.code)))).toBe(true);
  expect(isMatchComplete([])).toBe(false);
});

// S07.2
test("a match complete inside the window locks at its end; one complete after it, a window after that", () => {
  const fullTime = 0;
  expect(lockTime(fullTime, fullTime, HOUR_MS)).toBe(HOUR_MS);
  expect(lockTime(fullTime, HOUR_MS, HOUR_MS)).toBe(HOUR_MS);
  expect(lockTime(fullTime, HOUR_MS + 1, HOUR_MS)).toBe(2 * HOUR_MS + 1);
});

test("a stat taken away is a change to 0, and a stat sent as 0 or left out is no change", () => {
  expect(statChanges({ goal_assist: 1, touches: 9 }, { touches: 9 })).toEqual([{ stat: "goal_assist", locked: 1, sent: 0 }]);
  expect(statChanges({ winning_goal: 0 }, {})).toEqual([]);
});
