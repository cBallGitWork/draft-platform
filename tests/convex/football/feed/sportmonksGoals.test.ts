// A Sportmonks match's goals at full time when they don't add up to its score (spec/07 `S07.10`,
// `S07.11`, spec/20 `S20.32`; #4446, #4580, #4756): a goal missing, one too many, one with no result,
// and one ruled out but still sent, on the recorded Celtic 2-1 Rangers (Kyogo 12' and 45+1',
// Tavernier's penalty 55', McCowan on for Kyogo 68').

import { expect, test } from "vitest";
import { goalsRead } from "../../../../convex/football/feed/sportmonksGoals";
import { SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { sportmonksPlayerStats, WORKED_OUT } from "../../../../convex/football/feed/sportmonksPlayerStats";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/feed/sportmonksStats";
import { oldFirmRead as oldFirm } from "../../../support/convex/sportmonks.harness";
import { recordOf } from "../../../support/convex/teamPoints.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

/** The Old Firm at full time without Tavernier's penalty: two goals sent for its 2-1. */
const penaltyUnsent = () => oldFirm(SM_STATE.fullTime, (raw) => {
  raw.events = raw.events!.filter((event) => event.id !== 504);
});

test("S07.10, S07.11: goals short of the final score still give each man his stats and the result, but no winning goal, the read naming the match", () => {
  const records = sportmonksPlayerStats(penaltyUnsent());
  expect(goalsRead(penaltyUnsent()).short).toBe(`Sportmonks sent 2 goals for match ${SM.oldFirm}, its score 2-1`);
  expect(recordOf(records, SM.kyogo)).toMatchObject({ goals_scored: 2, [WORKED_OUT.wins]: 1, [WORKED_OUT.winningGoal]: 0 });
  expect(recordOf(records, SM.tavernier)).toMatchObject({ [WORKED_OUT.losses]: 1 });
  // The goal Celtic let in is missing from the events, so Schmeichel's own goals conceded tell it.
  expect(recordOf(records, SM.schmeichel)).toMatchObject({ goals_conceded: 1, [WORKED_OUT.cleanSheet]: 0 });
  expect(goalsRead(oldFirm()).short).toBeNull();
});

test("S07.10: a goal missing from between two sent is short too, the sent goal whose side can't be told left out", () => {
  const gap = oldFirm(SM_STATE.fullTime, (raw) => {
    raw.events = raw.events!.filter((event) => event.id !== 506);
  });
  expect(goalsRead(gap)).toMatchObject({ goals: [{ eventId: 502 }], short: expect.stringContaining("its score 2-1") });
  expect(recordOf(sportmonksPlayerStats(gap), SM.kyogo)).toMatchObject({ [WORKED_OUT.winningGoal]: 0 });
});

test("S07.10, S07.11: at full time a goal past the final score is left out, the goals not adding up and giving no winning goal", () => {
  const over = oldFirm(SM_STATE.fullTime, (raw) => {
    raw.events!.push({ ...raw.events!.find((event) => event.id === 502)!, id: 508, result: "3-1", minute: 80 });
  });
  const read = goalsRead(over);
  expect(read.goals.map(({ eventId }) => eventId)).not.toContain(508);
  expect(read.short).toBe(`Sportmonks sent 4 goals for match ${SM.oldFirm}, its score 2-1`);
  expect(recordOf(sportmonksPlayerStats(over), SM.kyogo)).toMatchObject({ [WORKED_OUT.wins]: 1, [WORKED_OUT.winningGoal]: 0 });
});

test("S07.10: at full time a goal with no result, or a second with the same result, is left out and the goals don't add up", () => {
  const noResult = oldFirm(SM_STATE.fullTime, (raw) => {
    raw.events!.find((event) => event.id === 504)!.result = null;
  });
  expect(goalsRead(noResult).short).toContain("its score 2-1");
  expect(goalsRead(noResult).goals.map(({ eventId }) => eventId)).not.toContain(504);
  const twice = oldFirm(SM_STATE.fullTime, (raw) => {
    raw.events!.push({ ...raw.events!.find((event) => event.id === 502)!, id: 508, minute: 2 });
  });
  expect(goalsRead(twice).short).toContain("its score 2-1");
  expect(goalsRead(twice).goals.filter(({ eventId }) => eventId === 502 || eventId === 508)).toHaveLength(1);
});

/** The Old Firm at full time ending `final` (home first), its goals and substitutions swapped for
 *  `events`, each a goal (`result` set) or a man going off with no one named on. */
const refereed = (final: [number, number], events: { id: number; minute: number; extra?: number; player: number; result?: string }[]) =>
  oldFirm(SM_STATE.fullTime, (raw) => {
    const [goal, sub] = [502, 501].map((id) => raw.events!.find((event) => event.id === id)!);
    raw.events = events.map(({ id, minute, extra, player, result }) => {
      const when = { id, minute, extra_minute: extra ?? null };
      return result === undefined ? { ...sub, ...when, player_id: null, related_player_id: player } : { ...goal, ...when, player_id: player, result };
    });
    raw.scores!.filter((row) => row.description === "CURRENT").forEach((row, side) => (row.score.goals = final[side]));
  });

test("S07.10, S20.32: at full time a goal whose score is repeated later was ruled out, so the later is kept and a man off before it keeps his clean sheet", () => {
  const match = refereed([1, 0], [
    { id: 601, minute: 20, player: SM.kyogo, result: "1-0" },
    { id: 602, minute: 66, player: SM.tavernier },
    { id: 603, minute: 75, player: SM.kyogo, result: "1-0" },
  ]);
  const read = goalsRead(match);
  expect(read.goals.map(({ eventId }) => eventId)).toEqual([603]);
  expect(read.short).toContain("its score 1-0");
  const records = sportmonksPlayerStats(match);
  expect(recordOf(records, SM.tavernier)).toMatchObject({ [WORKED_OUT.cleanSheet]: 1, [WORKED_OUT.cleanSheetHalfTime]: 1, [WORKED_OUT.goalsConcededHalfTime]: 0 });
  expect(recordOf(records, SM.kyogo)).toMatchObject({ [WORKED_OUT.wins]: 1, [WORKED_OUT.winningGoal]: 0 });
});

test("S07.10, S20.32: at full time a goal whose score a later one goes back on was ruled out, so the goals after it read for the right sides", () => {
  const match = refereed([1, 1], [
    { id: 601, minute: 10, player: SM.kyogo, result: "1-0" },
    { id: 602, minute: 30, player: SM.tavernier, result: "0-1" },
    { id: 603, minute: 70, player: SM.schmeichel },
    { id: 604, minute: 80, player: SM.mcCowan, result: "1-1" },
  ]);
  expect(goalsRead(match).goals.map(({ eventId, side }) => [eventId, side])).toEqual([[602, "away"], [604, "home"]]);
  expect(recordOf(sportmonksPlayerStats(match), SM.schmeichel)).toMatchObject({ [WORKED_OUT.cleanSheet]: 0 });
});

test("S07.10, S20.32: two goals in the same stoppage time are ordered by extra minute, so the 90+1 repeated at 90+6 is the one ruled out", () => {
  const match = refereed([1, 0], [
    { id: 601, minute: 90, extra: 1, player: SM.kyogo, result: "1-0" },
    { id: 602, minute: 90, extra: 3, player: SM.tavernier },
    { id: 603, minute: 90, extra: 6, player: SM.kyogo, result: "1-0" },
  ]);
  expect(goalsRead(match).goals.map(({ eventId }) => eventId)).toEqual([603]);
  expect(recordOf(sportmonksPlayerStats(match), SM.tavernier)).toMatchObject({ [WORKED_OUT.cleanSheet]: 1 });
});

test("S07.10, S20.32: a 45+1 goal gone back on at 45+4 was ruled out, so the goals after it read for the right sides", () => {
  const match = refereed([1, 1], [
    { id: 601, minute: 45, extra: 1, player: SM.kyogo, result: "1-0" },
    { id: 602, minute: 45, extra: 4, player: SM.tavernier, result: "0-1" },
    { id: 604, minute: 80, player: SM.mcCowan, result: "1-1" },
  ]);
  expect(goalsRead(match).goals.map(({ eventId, side }) => [eventId, side])).toEqual([[602, "away"], [604, "home"]]);
});

test("S07.10: two goals with the same minute and extra minute are a tie, so neither is ruled out and the second 1-0 is left out as before", () => {
  const match = refereed([1, 0], [
    { id: 601, minute: 90, extra: 2, player: SM.kyogo, result: "1-0" },
    { id: 603, minute: 90, extra: 2, player: SM.kyogo, result: "1-0" },
  ]);
  const read = goalsRead(match);
  expect(read.goals.map(({ eventId }) => eventId)).toEqual([601]);
  expect(read.short).toContain("its score 1-0");
});

test("S20.32: with the goals not adding up, a man's own goals conceded as sent settle his clean sheet, even where the goal missing is his own side's", () => {
  // Celtic win 1-0, their goal never sent: no goal Celtic let in is missing, yet Schmeichel's figure counts.
  const unsentWinner = (sent: number) =>
    oldFirm(SM_STATE.fullTime, (raw) => {
      raw.events = raw.events!.filter((event) => event.result === null || event.result === undefined);
      raw.scores!.filter((row) => row.description === "CURRENT").forEach((row, side) => (row.score.goals = [1, 0][side]));
      const details = raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.details!;
      details.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.goals_conceded)!.data!.value = sent;
    });
  expect(goalsRead(unsentWinner(1)).short).toContain("its score 1-0");
  expect(recordOf(sportmonksPlayerStats(unsentWinner(1)), SM.schmeichel)).toMatchObject({ goals_conceded: 1, [WORKED_OUT.cleanSheet]: 0 });
  expect(recordOf(sportmonksPlayerStats(unsentWinner(0)), SM.schmeichel)).toMatchObject({ goals_conceded: 0, [WORKED_OUT.cleanSheet]: 1 });
});
