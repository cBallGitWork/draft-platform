import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { CRON_TRIGGER, PING_URL_ENV } from "../../../convex/heartbeats/heartbeat";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { HOUR_MS } from "../../../convex/shared/time";
import { premierLeagueAlone } from "../../support/convex/seasonSync.harness";
import { waiverLeague } from "../../support/convex/waivers.harness";
import { freshConvex, pendingJobs, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

// The timed jobs off on development (#1997, S20.8): where TIMED_JOBS_ON is unset, each feed, waiver
// and trade job's cron entry reads no feed, schedules nothing and writes no row, so development
// spends none of the free plan's database reads on them. A run by hand still runs. Each test's
// "on" half is the same job on the live site, for the reads the flag removes.

const BASE = "https://hc-ping.com/ping-key";
/** 06:00 UK in winter, when the daily positions cron starts its run. */
const DAILY_RUN_AT = "2026-11-10T06:00:00Z";

let fetch: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv(PING_URL_ENV, BASE);
  fetch = vi.fn(async (_url: string) => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetch);
});

const jobsOff = () => vi.stubEnv(TIMED_JOBS_SETTING, "");
const fetched = () => fetch.mock.calls.map(([url]) => url as string);
const runRows = (t: TestConvex) =>
  t.run(async (ctx) => [
    ...(await ctx.db.query("sportmonksSyncs").collect()),
    ...(await ctx.db.query("matchStatsSyncs").collect()),
    ...(await ctx.db.query("sportmonksLiveTicks").collect()),
  ]);

test("off: the six-hourly read, late stats and the live tick fetch nothing and write no run row when their cron starts them", async () => {
  // Off, none is ever started.
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(DAILY_RUN_AT) + HOUR_MS / 2);
  const t = freshConvex();
  await premierLeagueAlone(t);
  jobsOff();
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: CRON_TRIGGER });
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: CRON_TRIGGER });
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  expect(fetched()).toEqual([]);
  expect(await runRows(t)).toEqual([]);
});

test("on, as on the live site: the same crons read and write their run rows and ping", async () => {
  // Held, so the failure email the six-hourly read schedules never fires into the next test; at the
  // top of an hour, when the 10-minute job pings (#2002).
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(DAILY_RUN_AT));
  const t = freshConvex();
  await premierLeagueAlone(t);
  // The six-hourly read of an empty faked feed fails, and is logged.
  silenceConsoleError();
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: CRON_TRIGGER });
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: CRON_TRIGGER });
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  // Its reads, and a ping from each but the live tick, whose check was deleted (#2097).
  expect(fetched().filter((url) => url.startsWith(BASE))).toEqual([`${BASE}/sportmonks-sync`, `${BASE}/late-stats`]);
  expect(fetched().length).toBeGreaterThan(2);
  // The six-hourly read's row; late stats with nothing due write none (#2002), nor does a tick with no match live.
  expect((await runRows(t)).length).toBe(1);
});

test("off: a sync run by hand still runs", async () => {
  jobsOff();
  vi.useFakeTimers();
  const t = freshConvex();
  await premierLeagueAlone(t);
  silenceConsoleError();
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: "manual" });
  expect(await runRows(t)).toHaveLength(1);
});

test("off: the daily positions cron starts no run; on, it starts one", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(DAILY_RUN_AT));
  const off = freshConvex();
  jobsOff();
  await off.mutation(internal.football.feed.sportmonksPositionsSync.daily, {});
  expect(await pendingJobs(off)).toEqual([]);

  vi.unstubAllEnvs();
  const on = freshConvex();
  await on.mutation(internal.football.feed.sportmonksPositionsSync.daily, {});
  expect(await pendingJobs(on, internal.football.feed.sportmonksPositionsSync.run)).toHaveLength(1);
});

test("off: the waiver and trade checks ask no league for anything and ping nothing; on, they do", async () => {
  vi.useFakeTimers();
  const { t } = await waiverLeague();
  const before = (await pendingJobs(t)).length;
  jobsOff();
  await t.mutation(internal.waivers.waiverRun.runDue, {});
  await t.mutation(internal.trades.tradeClose.closeDue, {});
  expect(await pendingJobs(t)).toHaveLength(before);

  vi.unstubAllEnvs();
  vi.stubEnv(PING_URL_ENV, BASE);
  await t.mutation(internal.waivers.waiverRun.runDue, {});
  await t.mutation(internal.trades.tradeClose.closeDue, {});
  expect(await pendingJobs(t, internal.waivers.waiverRun.runLeagueDue)).toHaveLength(1);
  expect((await pendingJobs(t, internal.heartbeats.heartbeat.beat)).map((job) => job.args)).toEqual([[{ check: "waiverRuns" }], [{ check: "tradeOffers" }]]);
});
