// Late stats from Sportmonks (#3457; spec/07, spec/20 "Timed jobs"): every 10 minutes each match past
// full time and not locked is read again, so a late correction counts until the lock and is recorded
// after it, and a match the live tick never finished still is. The league and its match are
// sportmonksLeague.harness.ts's; the recorded Old Firm is sent as Hull v Everton.

import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { liveFixturesUrl, SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonks";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/sportmonks/sportmonksStats";
import { SM_STATE, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { CRON_TRIGGER, PING_URL_ENV } from "../../../../convex/heartbeats/heartbeat";
import { TIMED_JOBS_SETTING } from "../../../../convex/outbound/deploymentSettings";
import { LIVE_WINDOW_MS } from "../../../../convex/shared/dueMatches";
import { DAY_MS, HOUR_MS, LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { UNSEEN_LOOKBACK_MS } from "../../../../convex/stats/matchStatsDue";
import { PREMIER_LEAGUE_TITLE } from "../../../../src/premierLeague/words";
import { feedsAt } from "../../../support/convex/feeds.harness";
import { insertClubs } from "../../../support/convex/footballRows.harness";
import { GAMEWEEK, HULL_SCORER, readTable, LEAGUE_KICKOFF, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { actingAs, ADMIN } from "../../../support/convex/leagues.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, PREMIER_LEAGUE, SCOTTISH, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, matchDelayedFrom, LEAGUE_LIVE_READ, liveRead, readLeague, statusOfMatch } from "../../../support/convex/sportmonksLeague.harness";
import { BELLOUMI } from "../../../support/convex/teamPoints.harness";
import { clockRunsTo, elapse, pendingJobs, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

const { tick } = internal.football.sportmonks.sportmonksLive;
const { run } = internal.football.sportmonks.sportmonksLateStats;
const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
/** The first late run past the live tick's window. */
const PAST_WINDOW = LEAGUE_KICKOFF + LIVE_WINDOW_MS + 10 * MINUTE_MS;

let league: ScoresLeague;
let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  league = await readLeague();
  ({ t } = league);
});

type Read = { data: RawFixture[] } | null;
/** Sportmonks answering `read`, refusing with none. */
function sending(read: Read) {
  const fetch = vi.fn(async (_url: string) => (read === null ? new Response(null, { status: 503 }) : Response.json(asHullEverton(read))));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
/** One live tick, or one late-stats run by the cron, at `at`, and what it asks for at once. */
async function minuteTickAt(at: number, read: Read) {
  vi.setSystemTime(at);
  sending(read);
  await t.action(tick, {});
  await elapse(t, 0);
}
async function lateRunAt(at: number, read: Read, trigger: "cron" | "manual" = CRON_TRIGGER) {
  vi.setSystemTime(at);
  const fetch = sending(read);
  await t.action(run, { trigger });
  await elapse(t, 0);
  return fetch;
}

const runs = () => t.run(async (ctx) => (await ctx.db.query("matchStatsSyncs").collect()).map(({ _id, _creationTime, ...row }) => row));
const status = () => t.run((ctx) => ctx.db.query("matchStatsStatus").unique());
const score = () => t.run((ctx) => ctx.db.query("matchScores").unique());
const lateCorrections = () => t.run((ctx) => ctx.db.query("lateStatCorrections").collect());
const records = () => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
const goalsHeld = async () => (await records()).find(({ playerCode }) => playerCode === HULL_SCORER)?.stats.goals_scored;
const annsPoints = async () => (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams[0].points!;

/** What the site's first scoring set gives for an assist. */
const ASSIST_POINTS = 3;

/** Hull's scorer given `goals` where the recording has two. */
const scorerWith = (goals: number) => (raw: RawFixture) =>
  void (raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find((detail) => detail.type_id === 52)!.data!.value = goals);

test("S07.2: a correction inside the window moves the points; one after the lock is recorded and moves nothing", async () => {
  await minuteTickAt(FULL_TIME, fullTimeRead());
  expect(await statusOfMatch(t)).toBe("complete");
  const before = await annsPoints();

  await lateRunAt(FULL_TIME + 10 * MINUTE_MS, fullTimeRead(scorerWith(1)));
  expect(await goalsHeld()).toBe(1);
  const corrected = await annsPoints();
  expect(corrected).toBeLessThan(before);
  expect(await runs()).toMatchObject([{ competition: PREMIER_LEAGUE, trigger: "cron", outcome: { ok: true, waiting: [], matches: [{ fixtureCode: HULL_EVERTON, ok: true, state: "complete", players: 4, changed: [HULL_SCORER] }] } }]);
  expect(await lateCorrections()).toEqual([]);

  // Its lock makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await clockRunsTo(t, Date.now() + HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
  await lateRunAt(Date.now() + HOUR_MS, fullTimeRead());
  expect(await goalsHeld()).toBe(1);
  expect(await annsPoints()).toBe(corrected);
  expect(await lateCorrections()).toMatchObject([{ fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, changes: [{ stat: "goals_scored", locked: 1, sent: 2 }] }]);
});

/** Belloumi, on Ann's bench and on for her for a man with no match, whose saved shot Hull's first goal was scored from: the rules' assist, as Sportmonks names none. */
const ruledMan = async () => (await records()).find(({ playerCode }) => playerCode === BELLOUMI)!.stats;
const goalOf = (raw: RawFixture) => raw.events!.find((event) => event.id === 502)!;
const mcCowanAssists = (raw: RawFixture) => void raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details!.push({ type_id: SPORTMONKS_STAT_IDS.assists, data: { value: 1 } });
const noShotLine = (raw: RawFixture) => void (raw.comments = raw.comments!.filter(({ comment }) => !comment.startsWith("Attempt saved")));

test("S24.30, S24.15: a Premier League goal sent with no assister gives the rules' pick his assist and its points, once however often it is read", async () => {
  await minuteTickAt(FULL_TIME, fullTimeRead(noShotLine));
  expect((await ruledMan()).assists).toBeUndefined();
  const without = await annsPoints();

  await lateRunAt(FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect((await ruledMan()).assists).toBe(1);
  expect(await annsPoints()).toBe(without + ASSIST_POINTS);

  await lateRunAt(FULL_TIME + 20 * MINUTE_MS, fullTimeRead());
  expect((await ruledMan()).assists).toBe(1);

  // The rules find nothing for it any more: the assist and its points go.
  await lateRunAt(FULL_TIME + 30 * MINUTE_MS, fullTimeRead(noShotLine));
  expect((await ruledMan()).assists).toBeUndefined();
  expect(await annsPoints()).toBe(without);
});

test("S24.2: Sportmonks' own assist for the goal, coming later on his stats, the goal or both, is the same one assist", async () => {
  await minuteTickAt(FULL_TIME, fullTimeRead());
  expect((await ruledMan()).assists).toBe(1);
  await lateRunAt(FULL_TIME + 10 * MINUTE_MS, fullTimeRead(mcCowanAssists));
  expect((await ruledMan()).assists).toBe(1);
  await lateRunAt(FULL_TIME + 20 * MINUTE_MS, fullTimeRead((raw) => {
    mcCowanAssists(raw);
    goalOf(raw).related_player_id = SM.mcCowan;
  }));
  expect((await ruledMan()).assists).toBe(1);
});

test("S10.12: a read that comes with no commentary keeps the rules' last answers, so nobody loses an assist to it", async () => {
  await minuteTickAt(FULL_TIME, fullTimeRead());
  await lateRunAt(FULL_TIME + 10 * MINUTE_MS, fullTimeRead((raw) => void delete raw.comments));
  expect((await ruledMan()).assists).toBe(1);
  expect((await t.run((ctx) => ctx.db.query("sportmonksMatches").unique()))!.ruledAssists).toContainEqual(expect.objectContaining({ eventId: 502, assisterId: BELLOUMI }));
});

test("a match whose live tick died is finished by the next run past its window, and the chain starts again", async () => {
  await minuteTickAt(LEAGUE_LIVE_READ, liveRead());
  await t.run(async (ctx) => {
    for (const { scheduledId } of await ctx.db.query("liveTickChains").collect()) await ctx.scheduler.cancel(scheduledId);
    await ctx.db.insert("fixtures", { code: 1, competition: PREMIER_LEAGUE, gameweek: 7, homeClubCode: 1, awayClubCode: 2, kickoff: PAST_WINDOW + DAY_MS });
  });
  expect(await pendingJobs(t, tick)).toEqual([]);

  const fetch = await lateRunAt(PAST_WINDOW, fullTimeRead());
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([liveFixturesUrl([HULL_EVERTON])]);
  expect(await statusOfMatch(t)).toBe("complete");
  expect(await score()).toMatchObject({ state: "fullTime" });
  expect((await pendingJobs(t, tick)).map(({ scheduledTime }) => scheduledTime)).toEqual([PAST_WINDOW + DAY_MS - LINEUPS_OUT_BEFORE_KICKOFF_MS]);
});

test("S20.39: a match first read long after it was played locks at once, its full time from its kickoff and not the read", async () => {
  const weekOn = LEAGUE_KICKOFF + 7 * DAY_MS;
  await lateRunAt(weekOn, fullTimeRead());
  expect(await status()).toMatchObject({ state: "locked", fullTimeAt: LEAGUE_KICKOFF + LIVE_WINDOW_MS, lockedAt: weekOn });
  expect((await records()).map(({ state }) => state)).toEqual(Array(4).fill("locked"));
});

test("S07.2: a match read long after with a man still missing waits for him, then locks an hour after he comes", async () => {
  // Its lock makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  const weekOn = LEAGUE_KICKOFF + 7 * DAY_MS;
  await lateRunAt(weekOn, fullTimeRead((raw) => void (raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details = [])));
  expect(await statusOfMatch(t)).toBe("provisional");

  const sent = weekOn + 10 * MINUTE_MS;
  await lateRunAt(sent, fullTimeRead());
  await clockRunsTo(t, sent + HOUR_MS - 1);
  expect(await statusOfMatch(t)).toBe("complete");
  await clockRunsTo(t, sent + HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
});

test("a match Sportmonks doesn't yet have at full time waits: its score is written and no stats are", async () => {
  await lateRunAt(PAST_WINDOW, liveRead());
  expect(await runs()).toMatchObject([{ outcome: { ok: true, matches: [], waiting: [HULL_EVERTON] } }]);
  expect(await score()).toMatchObject({ state: "live" });
  expect(await records()).toEqual([]);
  expect(await status()).toBeNull();
});

test.each([
  ["Sportmonks answers nothing", null, { ok: false }],
  ["the match is left out", { data: [] }, { ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: false, error: `Sportmonks sent no match ${HULL_EVERTON}` }] }],
])("S10.12: a run where %s keeps the points as last read, delayed, and its row says why", async (_, badRead, outcome) => {
  silenceConsoleError();
  await minuteTickAt(LEAGUE_LIVE_READ, liveRead());
  const before = await records();
  await lateRunAt(PAST_WINDOW, badRead);
  expect(await runs()).toMatchObject([{ competition: PREMIER_LEAGUE, outcome }]);
  expect(await records()).toEqual(before);
  expect(await matchDelayedFrom(t)).toBe(PAST_WINDOW);
});

test("S20.39: each competition is read in its own call with its own row, so one refused fails alone, under its own name", async () => {
  silenceConsoleError();
  const scottishMatch = 77;
  await t.run((ctx) => ctx.db.insert("fixtures", { code: scottishMatch, competition: SCOTTISH, gameweek: 6, homeClubCode: 1, awayClubCode: 2, kickoff: LEAGUE_KICKOFF }));
  vi.setSystemTime(PAST_WINDOW);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === liveFixturesUrl([scottishMatch]) ? new Response(null, { status: 403 }) : Response.json(asHullEverton(fullTimeRead())))));
  await t.action(run, { trigger: CRON_TRIGGER });

  expect((await runs()).map(({ competition, outcome }) => [competition, outcome.ok])).toEqual([[SCOTTISH, false], [PREMIER_LEAGUE, true]]);
  expect(await statusOfMatch(t)).toBe("complete");
  const rows = (await feedsAt(t, PAST_WINDOW)).feeds.filter(({ feed }) => feed === "matchStats");
  expect(rows.map(({ competition, state }) => [competition, state])).toEqual([["Scottish Premiership", "failing"], [PREMIER_LEAGUE_TITLE, "fine"]]);
});

test("#2002: with nothing due the cron calls nobody and writes no row, only each competition's kickoff to read from; a run by hand writes its rows", async () => {
  const before = LEAGUE_KICKOFF - DAY_MS;
  expect(await lateRunAt(before, null)).not.toHaveBeenCalled();
  expect(await runs()).toEqual([]);
  const unseen = await t.run(async (ctx) => (await ctx.db.query("matchStatsUnseenFrom").collect()).map(({ competition, kickoff }) => [competition, kickoff]));
  expect(unseen).toEqual([[SCOTTISH, before - UNSEEN_LOOKBACK_MS], [PREMIER_LEAGUE, before - UNSEEN_LOOKBACK_MS]]);

  await lateRunAt(before, null, "manual");
  expect((await runs()).map(({ competition, trigger }) => [competition, trigger])).toEqual([[SCOTTISH, "manual"], [PREMIER_LEAGUE, "manual"]]);
});

test("S05.7: a match marked abandoned whose score is still live past the tick's window is read until its score ends, its stats unwritten", async () => {
  await minuteTickAt(LEAGUE_LIVE_READ, liveRead());
  await t.run((ctx) => insertClubs(ctx, [HULL_CITY, EVERTON_CLUB]));
  // The mark makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await elapse(t, 0);

  const dayOn = LEAGUE_LIVE_READ + DAY_MS;
  await lateRunAt(dayOn, liveRead((raw) => void (raw.state_id = SM_STATE.abandoned)));
  expect(await score()).toMatchObject({ state: "upcoming", homeGoals: null, awayGoals: null });
  expect(await records()).toEqual([]);
  expect(await statusOfMatch(t)).toBe("locked");

  expect(await lateRunAt(dayOn + 10 * MINUTE_MS, liveRead())).not.toHaveBeenCalled();
});

test("S05.46: a match whose abandoned mark is taken back is read again, and its records written afresh", async () => {
  await minuteTickAt(FULL_TIME, fullTimeRead());
  await t.run((ctx) => insertClubs(ctx, [HULL_CITY, EVERTON_CLUB]));
  silenceConsoleError();
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
  expect(await records()).toEqual([]);

  await lateRunAt(FULL_TIME + DAY_MS, fullTimeRead());
  expect(await records()).toHaveLength(4);
  expect(await statusOfMatch(t)).toBe("complete");
});

test("S20.8: with no token, or timed jobs off, the cron does nothing; on, it tells Healthchecks late-stats ran", async () => {
  vi.stubEnv(PING_URL_ENV, "https://hc-ping.com/ping-key");
  const onTheHour = LEAGUE_KICKOFF - DAY_MS;
  vi.stubEnv(TIMED_JOBS_SETTING, "");
  expect(await lateRunAt(onTheHour, null)).not.toHaveBeenCalled();
  vi.stubEnv(TIMED_JOBS_SETTING, "1");
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, "");
  expect(await lateRunAt(onTheHour, null)).not.toHaveBeenCalled();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  // Healthchecks answers with the same refusal, which is logged.
  silenceConsoleError();
  expect((await lateRunAt(onTheHour, null)).mock.calls.map(([url]) => url)).toEqual(["https://hc-ping.com/ping-key/late-stats"]);
});
