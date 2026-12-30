// Each man's match stats from a Sportmonks match (#1415, spec/07 `S07.4`, `S07.10`, `S07.11`, `S07.12`, spec/05
// `S05.16`): the recorded Celtic v Rangers (2-1: Kyogo 12' and 45+1', Tavernier's penalty 55',
// McCowan on for Kyogo 68') mapped to one record per man, and the stats no type sends worked out.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { sides } from "../../../../convex/football/feed/sportmonks";
import { blankGoalAssists } from "../../../../convex/football/feed/sportmonksAssists";
import { mapSportmonksMatch } from "../../../../convex/football/feed/sportmonksMatch";
import {
  halfTimeReached,
  sportmonksPlayerStats,
  WORKED_OUT,
  type SportmonksMatchRead,
} from "../../../../convex/football/feed/sportmonksPlayerStats";
import { goalsRead } from "../../../../convex/football/feed/sportmonksGoals";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SM_EVENT_TYPE, SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { isMatchComplete } from "../../../../convex/stats/matchRecords";
import { freshConvex, silenceConsoleError } from "../../../support/convex/test.harness";
import { FULL_STATS, recordedMatch } from "../../../support/recorded/gw6.payloads";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";
import { mcCowanSent, stubSportmonks, sync, ticks, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { recordOf } from "../../../support/convex/teamPoints.harness";

useSportmonks();

/** The recorded Old Firm, at the state given, as the mapper reads it. */
function oldFirm(stateId: number = SM_STATE.fullTime, change: (raw: RawFixture) => void = () => {}): SportmonksMatchRead {
  const raw = sportmonksLiveRead().data[0];
  raw.state_id = stateId;
  change(raw);
  return readOf(raw, stateId);
}

/** `raw` as the mapper reads it. */
function readOf(raw: RawFixture, stateId: number = SM_STATE.fullTime): SportmonksMatchRead {
  const match = mapSportmonksMatch(raw);
  const { score, men, events } = match;
  const { home, away } = sides(raw);
  return { score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(stateId), men, events, ruledAssists: blankGoalAssists(match) };
}

/** A man's whole record; his stats alone come from `recordOf`. */
const sportmonksRecordOf = (records: ReturnType<typeof sportmonksPlayerStats>, player: number) =>
  records.find((record) => record.playerCode === player)!;

test("the recorded Scottish match maps to one record per named man, keyed on Sportmonks' ids", () => {
  const records = sportmonksPlayerStats(oldFirm());
  expect(records.map(({ playerCode, fixtureCode, clubCode, started, played }) => [playerCode, fixtureCode, clubCode, started, played])).toEqual([
    [SM.schmeichel, SM.oldFirm, SM.celtic, true, true],
    [SM.kyogo, SM.oldFirm, SM.celtic, true, true],
    [SM.mcCowan, SM.oldFirm, SM.celtic, false, true],
    [SM.tavernier, SM.oldFirm, SM.rangers, true, true],
  ]);
});

test("each statistic type becomes its catalogue stats, one type filling two where the catalogue has two; a type with none is not kept", () => {
  const records = sportmonksPlayerStats(oldFirm());
  expect(recordOf(records, SM.kyogo)).toMatchObject({ minutes: 67, goals_scored: 2, ontarget_scoring_att: 3 });
  expect(Object.keys(recordOf(records, SM.kyogo))).not.toContain("118");
  const tackler = sportmonksPlayerStats(oldFirm(SM_STATE.fullTime, (raw) => raw.lineups![0].details!.push({ type_id: 78, data: { value: 4 } })));
  expect(recordOf(tackler, SM.schmeichel)).toMatchObject({ tackles: 4, total_tackle: 4 });
});

test("appearance, start and subs come from the lineups and the substitution", () => {
  const records = sportmonksPlayerStats(oldFirm());
  const worked = (player: number) => {
    const stats = recordOf(records, player);
    return [stats[WORKED_OUT.appearances], stats[WORKED_OUT.started], stats[WORKED_OUT.subOn], stats[WORKED_OUT.subOff]];
  };
  expect(worked(SM.kyogo)).toEqual([1, 1, 0, 1]);
  expect(worked(SM.mcCowan)).toEqual([1, 0, 1, 0]);
  expect(worked(SM.tavernier)).toEqual([1, 1, 0, 0]);
});

test("an unused substitute is stored, marked as not having played, with no stats and no result", () => {
  const unused = (raw: RawFixture) => {
    raw.events = raw.events!.filter((event) => event.type_id !== SM_EVENT_TYPE.substitution);
  };
  const mcCowan = sportmonksRecordOf(sportmonksPlayerStats(oldFirm(SM_STATE.fullTime, unused)), SM.mcCowan);
  expect(mcCowan).toMatchObject({ started: false, played: false, stats: {} });
});

test("S24.15: a ruled assist is one more on Sportmonks' own count; a man it has sent no stats for is given none while it is played", () => {
  const assists = (change: (raw: RawFixture) => void, stateId: number = SM_STATE.fullTime) => recordOf(sportmonksPlayerStats(oldFirm(stateId, change)), SM.mcCowan).assists;
  expect(assists(mcCowanSent)).toBe(1);
  expect(assists(() => {}, SM_STATE.secondHalf)).toBeUndefined();
});

test("at full time the winners win, the losers lose, and the winning goal is the one that put Celtic ahead for good", () => {
  const records = sportmonksPlayerStats(oldFirm());
  const result = (player: number) => {
    const stats = recordOf(records, player);
    return [stats[WORKED_OUT.wins], stats[WORKED_OUT.draws], stats[WORKED_OUT.losses], stats[WORKED_OUT.winningGoal]];
  };
  expect(result(SM.kyogo)).toEqual([1, 0, 0, 1]);
  expect(result(SM.mcCowan)).toEqual([1, 0, 0, 0]);
  expect(result(SM.tavernier)).toEqual([0, 0, 1, 0]);
});

/** Goals at the minutes given, each "home-away" after it, scored by `scorer`. */
function goals(raw: RawFixture, list: { minute: number; extra?: number; result: string; scorer: number; type?: number }[]) {
  raw.events = [
    ...raw.events!.filter((event) => ![SM_EVENT_TYPE.goal, SM_EVENT_TYPE.penaltyGoal, SM_EVENT_TYPE.ownGoal].includes(event.type_id as 14)),
    ...list.map((goal, at) => ({ ...raw.events![1], id: 900 + at, type_id: goal.type ?? SM_EVENT_TYPE.goal, player_id: goal.scorer, minute: goal.minute, extra_minute: goal.extra ?? null, result: goal.result })),
  ];
  const [home, away] = list.at(-1)?.result.split("-").map(Number) ?? [0, 0];
  raw.scores = raw.scores!.map((score) => (score.description === "CURRENT" ? { ...score, score: { ...score.score, goals: score.score.participant === "home" ? home : away } } : score));
}

test("in a 3-1 that went 1-0, 2-0, 2-1, 3-1, the winning goal is the 1-0", () => {
  const read = oldFirm(SM_STATE.fullTime, (raw) =>
    goals(raw, [
      { minute: 10, result: "1-0", scorer: SM.schmeichel },
      { minute: 20, result: "2-0", scorer: SM.kyogo },
      { minute: 50, result: "2-1", scorer: SM.tavernier },
      { minute: 80, result: "3-1", scorer: SM.kyogo },
    ]),
  );
  const winner = sportmonksPlayerStats(read).filter((record) => record.stats[WORKED_OUT.winningGoal] === 1);
  expect(winner.map((record) => record.playerCode)).toEqual([SM.schmeichel]);
});

test("nobody has the winning goal when it was an own goal, or in a draw, where everyone who played draws", () => {
  const ownGoal = oldFirm(SM_STATE.fullTime, (raw) => goals(raw, [{ minute: 10, result: "1-0", scorer: SM.tavernier, type: SM_EVENT_TYPE.ownGoal }]));
  expect(sportmonksPlayerStats(ownGoal).map((record) => record.stats[WORKED_OUT.winningGoal])).toEqual([0, 0, 0, 0]);
  const draw = sportmonksPlayerStats(oldFirm(SM_STATE.fullTime, (raw) => goals(raw, [{ minute: 10, result: "1-0", scorer: SM.kyogo }, { minute: 50, result: "1-1", scorer: SM.tavernier }])));
  expect(draw.map((record) => [record.stats[WORKED_OUT.draws], record.stats[WORKED_OUT.winningGoal]])).toEqual([[1, 0], [1, 0], [1, 0], [1, 0]]);
});

test("before full time no result or winning goal is given", () => {
  const stats = recordOf(sportmonksPlayerStats(oldFirm(SM_STATE.secondHalf)), SM.kyogo);
  expect([WORKED_OUT.wins, WORKED_OUT.draws, WORKED_OUT.losses, WORKED_OUT.winningGoal].filter((stat) => stat in stats)).toEqual([]);
});

test("a goal at 44' counts against the half-time clean sheet and goals conceded; one at 46' does not", () => {
  const read = oldFirm(SM_STATE.fullTime, (raw) =>
    goals(raw, [
      { minute: 44, result: "0-1", scorer: SM.tavernier },
      { minute: 46, result: "1-1", scorer: SM.kyogo },
    ]),
  );
  const records = sportmonksPlayerStats(read);
  const halfTime = (player: number) => {
    const stats = recordOf(records, player);
    return [stats[WORKED_OUT.cleanSheetHalfTime], stats[WORKED_OUT.goalsConcededHalfTime]];
  };
  expect(halfTime(SM.schmeichel)).toEqual([0, 1]);
  expect(halfTime(SM.tavernier)).toEqual([1, 0]);
});

test("a goal in the first half's added time (45+1') is before half-time; the half-time stats are a starter's alone", () => {
  const records = sportmonksPlayerStats(oldFirm());
  expect(recordOf(records, SM.tavernier)).toMatchObject({ [WORKED_OUT.cleanSheetHalfTime]: 0, [WORKED_OUT.goalsConcededHalfTime]: 2 });
  expect(recordOf(records, SM.schmeichel)).toMatchObject({ [WORKED_OUT.cleanSheetHalfTime]: 1, [WORKED_OUT.goalsConcededHalfTime]: 0 });
  expect(WORKED_OUT.cleanSheetHalfTime in recordOf(records, SM.mcCowan)).toBe(false);
});

test("before half-time no half-time stats are given", () => {
  const stats = recordOf(sportmonksPlayerStats(oldFirm(SM_STATE.firstHalf)), SM.schmeichel);
  expect(WORKED_OUT.cleanSheetHalfTime in stats).toBe(false);
});

test("S07.7: a substitute on after a goal keeps his clean sheet once he has 60 minutes; the man he replaced loses his", () => {
  const earlySub = (raw: RawFixture) => {
    goals(raw, [{ minute: 20, result: "0-1", scorer: SM.tavernier }]);
    raw.events!.find((event) => event.type_id === SM_EVENT_TYPE.substitution)!.minute = 25;
    raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details = [{ type_id: 119, data: { value: 65 } }];
  };
  const records = sportmonksPlayerStats(oldFirm(SM_STATE.fullTime, earlySub));
  expect([SM.mcCowan, SM.kyogo].map((player) => recordOf(records, player)[WORKED_OUT.cleanSheet])).toEqual([1, 0]);
});

test("a match is complete at full time once every man who played has sent his stats", () => {
  expect(isMatchComplete(sportmonksPlayerStats(oldFirm(SM_STATE.fullTime, mcCowanSent)))).toBe(true);
});

test("a starter missing from lineups.details keeps the match provisional, as does a sub who came on with none", () => {
  const noKeeper = oldFirm(SM_STATE.fullTime, (raw) => {
    mcCowanSent(raw);
    delete raw.lineups![0].details;
  });
  expect(isMatchComplete(sportmonksPlayerStats(noKeeper))).toBe(false);
  expect(sportmonksRecordOf(sportmonksPlayerStats(noKeeper), SM.schmeichel).arrived).toBe(false);
  expect(isMatchComplete(sportmonksPlayerStats(oldFirm()))).toBe(false);
});

test("a man sent twice in one match is one man, the later row winning (S07.13)", () => {
  const twice = oldFirm(SM_STATE.fullTime, (raw) => {
    const kyogo = raw.lineups!.find((man) => man.player_id === SM.kyogo)!;
    raw.lineups!.push({ ...kyogo, details: [{ type_id: 119, data: { value: 70 } }] });
  });
  const records = sportmonksPlayerStats(twice);
  expect(records.map((record) => record.playerCode)).toEqual([SM.schmeichel, SM.kyogo, SM.mcCowan, SM.tavernier]);
  expect(recordOf(records, SM.kyogo).minutes).toBe(70);
});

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

test("the live tick stores each man's stats, and a match whose stats can't be worked out still has its score, failing on the row", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  const read = sportmonksLiveRead();
  stubSportmonks(async () => Response.json(read));
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  const held = await t.run((ctx) => ctx.db.query("playerMatchStats").collect());
  expect(held.map(({ playerCode, played, state }) => [playerCode, played, state])).toEqual([
    [SM.schmeichel, true, "provisional"],
    [SM.kyogo, true, "provisional"],
    [SM.mcCowan, true, "provisional"],
    [SM.tavernier, true, "provisional"],
  ]);

  const bad = sportmonksLiveRead();
  bad.data[0].events!.find((event) => event.id === 504)!.result = null;
  stubSportmonks(async () => Response.json(bad));
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  const [, row] = await ticks(t);
  expect(row.outcome).toEqual({
    ok: true,
    matches: [{ fixtureCode: SM.oldFirm, ok: false, error: `players' stats: Sportmonks sent goal 504 in match ${SM.oldFirm} with result null`, waiting: true }],
  });
});

test("S14.8 each starter's record keeps where he lined up, in the formation his side's starters draw; a substitute's has none", () => {
  const { coyle, mcBurnie, johnson, belloumi } = FULL_STATS;
  const raw = recordedMatch();
  const records = sportmonksPlayerStats(readOf(raw));
  const placeOf = ({ code }: { code: number }) => sportmonksRecordOf(records, code).formationPlace;
  // The recording sends the formations too: 5-4-1 for Hull, 4-2-3-1 for Everton.
  const drawn = new Map(raw.formations!.map(({ participant_id, formation }) => [participant_id, formation]));
  for (const { started, clubCode, formationPlace } of records) expect(formationPlace?.formation).toBe(started ? drawn.get(clubCode!) : undefined);
  expect([placeOf(coyle)!.line, placeOf(mcBurnie)]).toEqual([1, { formation: "5-4-1", line: 3, place: 0 }]);
  expect(placeOf(johnson)).toMatchObject({ formation: "4-2-3-1", line: 3 });
  expect(sportmonksRecordOf(records, belloumi.code)).not.toHaveProperty("formationPlace");
});

test.each([["unsent", null], ["in another form", "left"]])("a side with one starter's place %s keeps no place for any of its men, and every stat is as it was", (_, field) => {
  const raw = recordedMatch();
  const whole = sportmonksPlayerStats(readOf(raw));
  raw.lineups!.find(({ player_id }) => player_id === FULL_STATS.mcBurnie.code)!.formation_field = field;
  const records = sportmonksPlayerStats(readOf(raw));
  const hull = sportmonksRecordOf(records, FULL_STATS.mcBurnie.code).clubCode;
  expect(records.filter(({ formationPlace }) => formationPlace !== undefined).map(({ clubCode }) => clubCode)).toEqual(Array(11).fill(records.find(({ clubCode }) => clubCode !== hull)!.clubCode));
  expect(records.map(({ stats }) => stats)).toEqual(whole.map(({ stats }) => stats));
});
