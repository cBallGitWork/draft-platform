import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { STALE_AFTER_MS, startRefusals } from "../../../convex/e2e/startGameweek";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { LIVE_WINDOW_MS } from "../../../convex/football/feed/dueMatches";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { GOALS } from "../../../convex/scoring/statKeys";
import { completeRecord } from "../../support/convex/footballRows.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import {
  draftedLeague, failedJobs, latestRun, matchesOf, WORLD_PLAYERS, pressFullTime, pressPlay, runsOut, storedScores, twoSeasons, type DraftedLeague,
} from "../../support/convex/testGameweeks.harness";
import { clockRunsTo, everyRow, expectRefused, pendingJobs, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// "Full time" (spec/20 S20.47, S20.48; #3084): every match of the gameweek whose deadline has
// passed ends now, kicked off or not, with the score and stats it has.

// Each plays whole gameweeks, several seconds of work.
vi.setConfig({ testTimeout: SLOW_TEST.timeout });

let t: TestConvex;
let league: DraftedLeague;
beforeEach(async () => {
  t = await twoSeasons(true);
  league = await draftedLeague(t);
});

const fullTime = async () => {
  const pressed = await pressFullTime(t);
  await runsOut(t);
  return pressed;
};
const nextDeadline = async () => {
  await (await asAdmin(t)).mutation(api.admin.testMode.nextDeadline, {});
  await runsOut(t);
};
/** The run's job is lost, as when a deploy kills it. */
async function runNeverStarts() {
  const [job] = await pendingJobs(t, internal.e2e.gameweekRun.run);
  await t.run((ctx) => ctx.scheduler.cancel(job._id));
}
/** How many gameweeks test mode has a row for. */
const runsHeld = async () => (await t.run((ctx) => ctx.db.query("testGameweeks").collect())).length;
const done = { how: "fullTime", state: "done", problem: null, leaguesLeft: [], recordedSeason: null, matches: 3, matchesEnded: 3 };
const scoresIn = async (gameweek: number) => {
  const { matchScores } = (await everyRow(t)) as { matchScores: { fixtureId: number; state: string; homeGoals: number; awayGoals: number }[] };
  const of = new Map(matchScores.map((row) => [row.fixtureId, row]));
  return matchesOf(gameweek).map(({ fixtureId }) => {
    const row = of.get(fixtureId);
    return row === undefined ? null : [row.state, row.homeGoals, row.awayGoals];
  });
};
const statsHeldIn = (fixtureId: number) =>
  t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).filter((row) => row.fixtureId === fixtureId).map(({ playerId, played, arrived, stats, state, held }) => ({ playerId, played, arrived, stats, state, held })));
/** The first match of the gameweek as a live tick left it: 2-1, one man's goal in, one man still awaited. */
async function firstMatchLive(gameweek = 1) {
  const [{ fixtureId, homeClubId }] = matchesOf(gameweek);
  const [scorer, awaited] = WORLD_PLAYERS.filter(({ clubId }) => clubId === homeClubId).map((player) => player.playerId);
  await t.mutation(internal.football.matches.matchScores.upsertScores, {
    readBy: "live", competition: PREMIER_LEAGUE, readAt: Date.now(), reads: [{ fixtureId, state: "live", homeGoals: 2, awayGoals: 1, minutes: 60 }],
  });
  const { state: _state, competition: _competition, season: _season, ...record } = completeRecord(scorer, fixtureId, { [GOALS]: 2, minutes: 60 });
  await t.mutation(internal.stats.liveStats.upsertLive, {
    fixtureId, competition: PREMIER_LEAGUE, readAt: Date.now(), minute: 60,
    records: [record, { ...record, playerId: awaited, played: null, arrived: false, stats: {} }],
  });
  return { fixtureId, scorer, awaited };
}

describe("S20.48: Full time", () => {
  test("ends every match 0-0 with no new stats, kicked off or not, and settles the table but no bids", async () => {
    await nextDeadline();
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect(await scoresIn(1)).toEqual([["fullTime", 0, 0], ["fullTime", 0, 0], ["fullTime", 0, 0]]);
    for (const { fixtureId } of matchesOf(1)) expect(await statsHeldIn(fixtureId)).toEqual([]);
    expect([...(await storedScores(t, league.leagueId, 1)).values()]).toEqual([0, 0, 0, 0]);
    expect(await t.run((ctx) => ctx.db.query("waiverOrders").collect())).toEqual([]);
    expect(await failedJobs(t)).toEqual([]);
  });

  test("leaves a match the score and stats it has", async () => {
    await nextDeadline();
    await clockRunsTo(t, Date.now() + HOUR_MS);
    const { fixtureId, scorer, awaited } = await firstMatchLive();
    await fullTime();
    expect((await scoresIn(1))[0]).toEqual(["fullTime", 2, 1]);
    expect(await statsHeldIn(fixtureId)).toEqual([
      { playerId: scorer, played: true, arrived: true, stats: { [GOALS]: 2, minutes: 60 }, state: "locked", held: undefined },
      { playerId: awaited, played: false, arrived: true, stats: {}, state: "locked", held: undefined },
    ]);
  });

  test("still finds the gameweek once a sync has put its kick-offs back", async () => {
    await nextDeadline();
    await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: matchesOf(1) });
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    const kickoffs = await t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).filter(({ fixtureId }) => matchesOf(1).some((match) => match.fixtureId === fixtureId)).map(({ kickoff }) => kickoff));
    for (const kickoff of kickoffs) expect(kickoff).toBeLessThanOrEqual(Date.now());
  });

  test("ends the earliest gameweek not over, then the next", async () => {
    await nextDeadline();
    await nextDeadline();
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await fullTime()).toEqual({ gameweek: 2 });
    await expectRefused(pressFullTime(t), startRefusals.noneUnderWay);
  });

  test("ends a Play stopped part-way, what it had played standing", async () => {
    silenceConsoleError();
    const [first, second] = matchesOf(1);
    await t.run((ctx) => ctx.db.insert("playerMatchStats", { ...completeRecord(999_999, second.fixtureId, { [GOALS]: 1 }), state: "provisional" }));
    await pressPlay(t);
    await runsOut(t);
    expect(await latestRun(t)).toMatchObject({ state: "stopped", matchesEnded: 1 });
    const played = await statsHeldIn(first.fixtureId);

    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toMatchObject({ gameweek: 1, how: "fullTime", state: "done", matchesEnded: 3 });
    expect(await statsHeldIn(first.fixtureId)).toEqual(played);
    expect((await storedScores(t, league.leagueId, 1)).size).toBe(4);
    expect(await runsHeld()).toBe(1);
  });

  test("ends a Play stopped with every match over, its bids left", async () => {
    await pressPlay(t);
    await runsOut(t);
    await t.run(async (ctx) => {
      const run = await ctx.db.query("testGameweeks").unique();
      await ctx.db.patch("testGameweeks", run!._id, { state: "stopped", problem: "The scores couldn't be stored" });
    });
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toMatchObject({ gameweek: 1, how: "fullTime", state: "done", problem: null });
  });

  test("leaves a league made after the gameweek's deadline out of it, its season still to start", async () => {
    await nextDeadline();
    await clockRunsTo(t, Date.now() + HOUR_MS);
    const { leagueId } = await (await asAdmin(t)).mutation(api.admin.testLeague.seed, {});
    await clockRunsTo(t, Date.now() + MINUTE_MS);
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect((await storedScores(t, leagueId, 1)).size).toBe(0);
    expect((await storedScores(t, league.leagueId, 1)).size).toBe(4);
  });

  test("ends a Play whose job died, two minutes after its last step", async () => {
    await pressPlay(t);
    await runNeverStarts();
    await expectRefused(pressFullTime(t), startRefusals.alreadyPlaying(1));
    await clockRunsTo(t, Date.now() + STALE_AFTER_MS);
    expect(await fullTime()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toMatchObject({ gameweek: 1, how: "fullTime", state: "done", matchesEnded: 3 });
    expect(await scoresIn(1)).toEqual([["fullTime", 0, 0], ["fullTime", 0, 0], ["fullTime", 0, 0]]);
    expect(await runsHeld()).toBe(1);
  });

  test("asks for no recap, as each is a paid call", async () => {
    const claude = fakeClaude();
    await nextDeadline();
    await fullTime();
    expect((await storedScores(t, league.leagueId, 1)).size).toBe(4);
    expect(claude.asked).toEqual([]);
  });
});

describe("S20.48: a match marked abandoned", () => {
  const markFirst = async (at: number) => {
    const [{ fixtureId }] = matchesOf(1);
    await t.run((ctx) => ctx.db.insert("abandonedMatches", { fixtureId, by: "craig@example.com", at, teamSheet: [] }));
    return fixtureId;
  };
  const marks = () => t.run((ctx) => ctx.db.query("abandonedMatches").collect());

  test("and over stays never played", async () => {
    await nextDeadline();
    await clockRunsTo(t, Date.now() + HOUR_MS);
    const [{ fixtureId }] = matchesOf(1);
    await (await asAdmin(t)).mutation(api.match.abandonedMatches.mark, { fixtureId });
    await runsOut(t);
    await fullTime();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect(await marks()).toHaveLength(1);
    expect((await scoresIn(1))[0]).toBeNull();
  });

  test("with a new date since loses the mark and ends like any other", async () => {
    const code = await markFirst(Date.now() - DAY_MS);
    await t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureId: code, competition: PREMIER_LEAGUE, state: "locked", fullTimeAt: Date.now() - DAY_MS, lastReadAt: Date.now() - DAY_MS }));
    await nextDeadline();
    await fullTime();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect(await marks()).toEqual([]);
    expect((await scoresIn(1))[0]).toEqual(["fullTime", 0, 0]);
    expect((await storedScores(t, league.leagueId, 1)).size).toBe(4);
  });
});

describe("S20.48: it refuses, and nothing moves", () => {
  async function refusedAsIs(reason: string) {
    await asAdmin(t);
    const before = await everyRow(t);
    await expectRefused(pressFullTime(t), reason);
    expect(await everyRow(t)).toEqual(before);
  }

  test("with no gameweek under way", () => refusedAsIs(startRefusals.noneUnderWay));

  test("with real results still to load, so a real gameweek is never ended 0-0 by accident", async () => {
    await nextDeadline();
    await clockRunsTo(t, Date.now() + LIVE_WINDOW_MS + HOUR_MS);
    await refusedAsIs(startRefusals.resultsMissing(1));
  });

  test("while a gameweek is being played", async () => {
    await pressPlay(t);
    await refusedAsIs(startRefusals.alreadyPlaying(1));
  });

  test("anyone but the admin, and everyone with the test-only setting off", async () => {
    await nextDeadline();
    await expectRefused((await actingAs(t, ANN)).mutation(api.admin.testGameweek.fullTime, {}), refusals.notAdmin);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    await expect(pressFullTime(t)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
    expect(await scoresIn(1)).toEqual([null, null, null]);
  });
});

test("S20.48: a run whose job died is carried on, however long after", async () => {
  await nextDeadline();
  await pressFullTime(t);
  await runNeverStarts();
  // The kick-offs are now longer ago than a match is read live.
  await clockRunsTo(t, Date.now() + LIVE_WINDOW_MS + STALE_AFTER_MS);
  expect(await fullTime()).toEqual({ gameweek: 1 });
  expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
});
