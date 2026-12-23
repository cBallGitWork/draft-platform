import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { LIVE_WINDOW_MS } from "../../../convex/shared/dueMatches";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../convex/shared/time";
import { stagedGw6, stageTime, tickAt } from "../../support/convex/liveStats.harness";
import { KICKOFF, withHullEverton } from "../../support/convex/matchStats.harness";
import { freshConvex, pendingJobs, type TestConvex } from "../../support/convex/test.harness";
import { LIVE_NOW, PREMIER_LEAGUE, premierLeagueOn, sync, TOKEN } from "../../support/convex/sportmonks.harness";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/sportmonks/sportmonks";
import { CRON_TRIGGER } from "../../../convex/heartbeats/heartbeat";
import type { ActionCtx } from "../../../convex/_generated/server";
import { chainedTick } from "../../../convex/stats/liveTicksChained";

// The live ticks run only near matches (#1999, the Convex quota): no cron calls them each minute
// (crons.test.ts), so a week with no match costs no tick at all. A sync arms the chain at the next
// match's window, and each tick schedules the next a minute on while it had a match to read. As
// every timed feed, it is off on development (S20.8).

beforeEach(() => vi.useFakeTimers());

const SHEETS_OPEN = KICKOFF - LINEUPS_OUT_BEFORE_KICKOFF_MS;
const ticksDue = async (t: TestConvex) => (await pendingJobs(t, internal.stats.liveStatsSync.tick)).map((job) => job.scheduledTime);
const armFromSync = (t: TestConvex) => t.mutation(internal.stats.liveTicks.arrange, { feed: "liveStats", ranTick: false, busy: null });
const sportmonksTicksDue = async (t: TestConvex) => (await pendingJobs(t, internal.football.sportmonks.sportmonksLive.tick)).map((job) => job.scheduledTime);
const armSportmonks = (t: TestConvex) => t.mutation(internal.stats.liveTicks.arrange, { feed: "sportmonksLive", ranTick: false, busy: null });

/** Hull v Everton held as Sportmonks' Premier League match, its token set: its tick reads the team
 *  sheets in the hour before kickoff (#1426), where FPL's runs from kickoff. */
async function withSportmonksMatch(): Promise<TestConvex> {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  const t = await withHullEverton();
  await premierLeagueOn(t);
  await t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, { competition: PREMIER_LEAGUE }));
  return t;
}

test("a sync arms one tick, at the hour before the next kickoff, however often it runs", async () => {
  const t = await withSportmonksMatch();
  vi.setSystemTime(KICKOFF - 2 * 24 * 60 * MINUTE_MS);

  await armSportmonks(t);
  await armSportmonks(t);
  expect(await sportmonksTicksDue(t)).toEqual([SHEETS_OPEN]);
});

test("a kickoff moved earlier moves the armed tick with it", async () => {
  const t = await withSportmonksMatch();
  vi.setSystemTime(KICKOFF - 2 * 24 * 60 * MINUTE_MS);
  await armSportmonks(t);

  const earlier = KICKOFF - 24 * 60 * MINUTE_MS;
  await t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, { kickoff: earlier }));
  await armSportmonks(t);
  expect(await sportmonksTicksDue(t)).toEqual([earlier - LINEUPS_OUT_BEFORE_KICKOFF_MS]);
});

// November's Premier League kickoffs, UK time and UTC alike: lunchtime, three o'clock, teatime, evening.
test.each(["12:30", "15:00", "17:30", "20:00"])(
  "SC-134 (spec/10: from the lineups, about an hour before kickoff): a %s kickoff arms the tick an hour before it",
  async (time) => {
    const t = await withSportmonksMatch();
    const kickoff = Date.parse(`2026-11-21T${time}:00Z`);
    await t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, { kickoff }));
    vi.setSystemTime(kickoff - 2 * 24 * 60 * MINUTE_MS);

    await armSportmonks(t);
    expect(await sportmonksTicksDue(t)).toEqual([kickoff - LINEUPS_OUT_BEFORE_KICKOFF_MS]);
  },
);

test("a tick before any window reads nothing and sleeps until the team sheets' hour", async () => {
  const t = await withSportmonksMatch();

  vi.setSystemTime(SHEETS_OPEN - MINUTE_MS);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.sportmonks.sportmonksLive.tick, {});
  expect(fetch).not.toHaveBeenCalled();
  expect(await sportmonksTicksDue(t)).toEqual([SHEETS_OPEN]);
});

test("while a match is live, each tick schedules the next a minute on", async () => {
  const t = await withHullEverton();

  await tickAt(t, stageTime(29), stagedGw6(29));
  expect(await ticksDue(t)).toEqual([stageTime(29) + MINUTE_MS]);
});

test("with no match left to come, a tick schedules nothing", async () => {
  const t = await withHullEverton();

  await tickAt(t, KICKOFF + LIVE_WINDOW_MS, stagedGw6(0));
  expect(await ticksDue(t)).toEqual([]);
  expect(await t.run((ctx) => ctx.db.query("liveTickChains").collect())).toEqual([]);
});

test("where timed jobs are off, nothing arms the tick", async () => {
  vi.stubEnv(TIMED_JOBS_SETTING, "");
  const t = await withHullEverton();
  vi.setSystemTime(SHEETS_OPEN - MINUTE_MS);

  await armFromSync(t);
  expect(await ticksDue(t)).toEqual([]);
});

test("where Sportmonks' token isn't set, its tick is never armed", async () => {
  const t = await withHullEverton();

  await t.mutation(internal.stats.liveTicks.arrange, { feed: "sportmonksLive", ranTick: false, busy: null });
  expect(await pendingJobs(t, internal.football.sportmonks.sportmonksLive.tick)).toEqual([]);
});

/** Kills each chain as a tick killed before it could schedule leaves it: its next run gone, its
 *  row left behind, stale. */
const killChains = (t: TestConvex) =>
  t.run(async (ctx) => {
    for (const { scheduledId } of await ctx.db.query("liveTickChains").collect()) await ctx.scheduler.cancel(scheduledId);
  });
const lateStatsRun = (t: TestConvex) => t.action(internal.stats.matchStatsSync.run, { trigger: CRON_TRIGGER });

test("S20.23 where timed jobs are off, as on development, Sportmonks' tick is never armed, token or not", async () => {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  vi.stubEnv(TIMED_JOBS_SETTING, "");
  vi.setSystemTime(LIVE_NOW);
  const t = freshConvex();
  await sync(t);

  await t.mutation(internal.stats.liveTicks.arrange, { feed: "sportmonksLive", ranTick: false, busy: null });
  await lateStatsRun(t);
  expect(await pendingJobs(t, internal.football.sportmonks.sportmonksLive.tick)).toEqual([]);
});

test("a chain that died starts again at the next late stats run", async () => {
  const t = await withHullEverton();
  vi.setSystemTime(KICKOFF - 2 * 24 * 60 * MINUTE_MS);
  await armFromSync(t);
  await killChains(t);
  expect(await ticksDue(t)).toEqual([]);

  await lateStatsRun(t);
  expect(await ticksDue(t)).toEqual([KICKOFF]);
});

test("Sportmonks' chain that died mid-match starts again at the next late stats run, a minute on", async () => {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  vi.setSystemTime(LIVE_NOW);
  const t = freshConvex();
  await sync(t);
  await t.action(internal.football.sportmonks.sportmonksLive.tick, {});
  await killChains(t);

  await lateStatsRun(t);
  const due = await pendingJobs(t, internal.football.sportmonks.sportmonksLive.tick);
  expect(due.map((job) => job.scheduledTime)).toEqual([LIVE_NOW + MINUTE_MS]);
});

test("a tick that throws still schedules its next, by what is due", async () => {
  const runMutation = vi.fn(async () => null);
  const ctx = { runMutation } as unknown as ActionCtx;

  await expect(chainedTick(ctx, "liveStats", () => Promise.reject(new Error("killed")))).rejects.toThrow("killed");
  expect(runMutation).toHaveBeenCalledWith(internal.stats.liveTicks.arrange, { feed: "liveStats", ranTick: true, busy: null });
});
