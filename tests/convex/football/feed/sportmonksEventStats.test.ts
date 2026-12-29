// A man who played and has none of his own stats sent at full time has them worked out from the
// match's goals, assists, cards and substitutions (spec/07 `S07.16`): the recorded Hull v Everton
// (2-2: Gelhardt 48', Dewsbury-Hall 55', Barry 68', Belloumi 74').

import { expect, test } from "vitest";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import { gameweekPlay } from "../../../../convex/lineup/autoSubs";
import type { Cell } from "../../../../convex/lineup/pitch";
import { CLASSIC_SCORING } from "../../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../../convex/scoring/scoring";
import { isWhole, statsIfWhole, statValue } from "../../../../convex/stats/matchRecords";
import { mergedHullEverton, withHullEvertonLive, withNoStatsOf } from "../../../support/convex/matchStats.harness";
import { BELLOUMI, DEWSBURY_HALL, GELHARDT, TZOLAKIS } from "../../../support/convex/teamPoints.harness";
import { recordedGw6, type Gw6Payloads } from "../../../support/recorded/gw6.payloads";

// Gelhardt started and scored at 48', off at 64'; Belloumi came on for him and scored at 74';
// Dewsbury-Hall scored at 55' and set up Barry's goal at 68'.
const CROOKS = 101282; // Hull, started, booked at 13', off at 65'
const STROUD = 608227; // Hull, on at 64', set up Belloumi's goal
const LATE_SUB = 631000; // Hull, on at 86'
const MIDFIELD: Cell = { area: "midfield", lane: "centre" };

/** `players` with none of their stats sent, mapped as the match stands at full time. */
function workedOutOf(players: readonly number[], payloads: Gw6Payloads = recordedGw6()) {
  for (const player of players) withNoStatsOf(payloads, player);
  const records = mergedHullEverton(payloads);
  return (player: number) => records.find(({ playerCode }) => playerCode === player)!;
}

/** `payloads` with Dewsbury-Hall sent off at 80'. */
function withDewsburyHallSentOff(payloads: Gw6Payloads): Gw6Payloads {
  const booking = payloads.match.events!.find(({ type_id }) => type_id === SM_EVENT_TYPE.yellowCard)!;
  payloads.match.events!.push({ ...booking, id: 1, type_id: SM_EVENT_TYPE.redCard, participant_id: 11, player_id: DEWSBURY_HALL, minute: 80, sort_order: 99 });
  return payloads;
}

test("S07.16: a starter with no stats sent at full time gets his minutes, goal, goals let in and booking from the match", () => {
  const recordOf = workedOutOf([GELHARDT, CROOKS]);
  expect(recordOf(GELHARDT).stats).toMatchObject({ minutes: 64, goals_scored: 1, assists: 0, goals_conceded: 1, yellow_cards: 0, clean_sheets: 0 });
  expect(recordOf(CROOKS).stats).toMatchObject({ minutes: 65, goals_scored: 0, goals_conceded: 1, yellow_cards: 1, red_cards: 0 });
});

test("S07.16: a man who came on is worked out from his coming on, his assist from the goal that names him", () => {
  const recordOf = workedOutOf([BELLOUMI, STROUD]);
  expect(recordOf(BELLOUMI).stats).toMatchObject({ minutes: 26, goals_scored: 1, assists: 0, goals_conceded: 1, total_sub_on: 1 });
  expect(recordOf(STROUD).stats).toMatchObject({ minutes: 26, goals_scored: 0, assists: 1, goals_conceded: 1 });
});

test.each([
  ["at 90'", 90, null],
  ["at 90+3'", 90, 3],
])("S07.16, S10.1: a man who comes on %s with no stats sent gets 1 minute, his 1 point, and counts as played", (_, minute, extraMinute) => {
  const payloads = recordedGw6();
  const cameOn = payloads.match.events!.find(({ type_id, player_id }) => type_id === SM_EVENT_TYPE.substitution && player_id === LATE_SUB)!;
  Object.assign(cameOn, { minute, extra_minute: extraMinute });
  const record = workedOutOf([LATE_SUB], payloads)(LATE_SUB);
  expect(record.stats).toMatchObject({ minutes: 1, goals_scored: 0, assists: 0, goals_conceded: 0 });
  expect(scoreMatch(statsIfWhole(record), CLASSIC_SCORING, MIDFIELD).total).toBe(1);
  expect(gameweekPlay([{ finished: true, minutes: statValue(record, "minutes") ?? 0, postponed: false }])).toBe("played");
});

test("S07.16: a man sent off is on until his red card, which counts", () => {
  const recordOf = workedOutOf([DEWSBURY_HALL], withDewsburyHallSentOff(recordedGw6()));
  expect(recordOf(DEWSBURY_HALL).stats).toMatchObject({ minutes: 80, goals_scored: 1, assists: 1, red_cards: 1, goals_conceded: 2 });
});

test("S07.16: a keeper's goals let in are worked out, and his saves, which no event tells, are left out, never 0", () => {
  const keeper = workedOutOf([TZOLAKIS])(TZOLAKIS);
  expect(keeper.stats).toMatchObject({ minutes: 90, goals_conceded: 2, clean_sheets: 0, penalties_missed: 0 });
  expect(keeper.stats).not.toHaveProperty("saves");
});

test("S07.16: his record still says his stats never arrived, names what was worked out, and counts", () => {
  const keeper = workedOutOf([TZOLAKIS])(TZOLAKIS);
  expect(keeper).toMatchObject({ arrived: false, played: true });
  expect(keeper.workedOut).toEqual(expect.arrayContaining(["minutes", "goals_scored", "assists", "yellow_cards", "red_cards", "goals_conceded"]));
  expect(keeper.workedOut).not.toContain("clean_sheets");
  expect(isWhole(keeper)).toBe(true);
  expect(statValue(keeper, "minutes")).toBe(90);
});

test("S07.16: nothing is worked out before full time, nor for a man whose own stats came", () => {
  const live = mergedHullEverton(withHullEvertonLive(withNoStatsOf(recordedGw6(), TZOLAKIS))).find(({ playerCode }) => playerCode === TZOLAKIS)!;
  expect(live.workedOut).toBeUndefined();
  expect(isWhole(live)).toBe(false);
  expect(mergedHullEverton().some(({ workedOut }) => workedOut !== undefined)).toBe(false);
});
