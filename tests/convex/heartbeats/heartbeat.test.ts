import { expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { PING_FAILED_LOG, PING_URL_ENV, scheduleHeartbeat, withHeartbeat } from "../../../convex/heartbeats/heartbeat";
import { freshConvex, pendingJobs, silenceConsoleError, everyJobRuns } from "../../support/convex/test.harness";
import { premierLeagueAlone } from "../../support/convex/seasonSync.harness";
import { MINUTE_MS } from "../../../convex/shared/time";

// The timed jobs' heartbeats to Healthchecks.io (docs/PLAN.md, "No monitoring"): a ping when a
// job finishes, a failure ping when it throws, and nothing at all with no ping address set.

const BASE = "https://hc-ping.com/ping-key";
/** The top of an hour, when a job run more often than hourly pings (#2002). */
const TOP_OF_HOUR = Date.parse("2026-11-10T12:00:00Z");

/** A fetch that answers every ping with `status`, recording each URL. */
function pings(status = 200) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("with no ping address set, a job runs and nothing is pinged or scheduled", async () => {
  vi.stubEnv(PING_URL_ENV, "");
  const fetch = pings();
  await expect(withHeartbeat("sportmonksSync", async () => "done")).resolves.toBe("done");
  const t = freshConvex();
  await t.run((ctx) => scheduleHeartbeat(ctx, "pruneRunLogs"));
  expect(await pendingJobs(t)).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

test("a job that finishes pings its own check; a run by hand pings nothing", async () => {
  vi.stubEnv(PING_URL_ENV, `${BASE}/`);
  const fetch = pings();
  await withHeartbeat("sportmonksPositions", async () => null);
  await withHeartbeat(null, async () => null);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${BASE}/sportmonks-positions`]);
});

test("a job that throws pings its check's failure, and still throws", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  const fetch = pings();
  await expect(
    withHeartbeat("lateStats", async () => {
      throw new Error("the read broke");
    }),
  ).rejects.toThrow("the read broke");
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${BASE}/late-stats/fail`]);
});

test("a ping Healthchecks refuses is logged and never fails the job", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  pings(503);
  const logged = silenceConsoleError();
  await expect(withHeartbeat("sportmonksSync", async () => null)).resolves.toBeNull();
  expect(logged).toHaveBeenCalledWith(PING_FAILED_LOG, "sportmonksSync", 503);
});

/** The pings among everything a job fetched. */
const pinged = (fetch: ReturnType<typeof pings>) => fetch.mock.calls.map(([url]) => url).filter((url) => url.startsWith(BASE));

// The live tick pings nothing: its Healthchecks check was deleted on 19 Nov 2026 (#2097).
test("each sync pings its check when the cron runs it, and not when it's run by hand; the live tick pings none", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  const fetch = pings();
  vi.useFakeTimers({ now: TOP_OF_HOUR });
  const t = freshConvex();
  await premierLeagueAlone(t);
  // The six-hourly read of an empty faked feed fails, and is logged.
  silenceConsoleError();
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: "manual" });
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: "manual" });
  expect(pinged(fetch)).toEqual([]);
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: "cron" });
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: "cron" });
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  expect(pinged(fetch)).toEqual([`${BASE}/sportmonks-sync`, `${BASE}/late-stats`]);
});

test("the daily clean-up pings once its last run log is pruned", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  const fetch = pings();
  vi.useFakeTimers();
  const t = freshConvex();
  await t.mutation(internal.admin.runLogs.prune, {});
  await everyJobRuns(t);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${BASE}/prune-run-logs`]);
});

test("the waiver runs and trade offers jobs each ping their check once they finish (#1346, S20.1, S20.2)", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  const fetch = pings();
  vi.useFakeTimers({ now: TOP_OF_HOUR });
  const t = freshConvex();
  await t.mutation(internal.waivers.waiverRun.runDue, {});
  await everyJobRuns(t);
  await t.mutation(internal.trades.tradeClose.closeDue, {});
  await everyJobRuns(t);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${BASE}/waiver-runs`, `${BASE}/trade-offers`]);
});

// Healthchecks is pinged hourly (#2002, the Convex quota): a job run more often pings only from
// its run in the hour's first interval, so the waiver and trade checks schedule no ping job the
// rest of the hour. Each Healthchecks check's period is an hour to match.
test("a job run more often than hourly pings only from the run in each hour's first interval; a failure always pings", async () => {
  vi.stubEnv(PING_URL_ENV, BASE);
  const fetch = pings();
  vi.useFakeTimers({ now: TOP_OF_HOUR + 10 * MINUTE_MS });
  await withHeartbeat("lateStats", async () => null, { minutes: 10 });
  await withHeartbeat("sportmonksSync", async () => null, { hours: 6 });
  await expect(withHeartbeat("waiverRuns", () => Promise.reject(new Error("the read broke")), { minutes: 5 })).rejects.toThrow("the read broke");
  vi.setSystemTime(TOP_OF_HOUR + 10 * MINUTE_MS - 1);
  await withHeartbeat("lateStats", async () => null, { minutes: 10 });
  expect(pinged(fetch)).toEqual([`${BASE}/sportmonks-sync`, `${BASE}/waiver-runs/fail`, `${BASE}/late-stats`]);

  vi.setSystemTime(TOP_OF_HOUR + 5 * MINUTE_MS);
  const t = freshConvex();
  await t.mutation(internal.waivers.waiverRun.runDue, {});
  await t.mutation(internal.trades.tradeClose.closeDue, {});
  expect(await pendingJobs(t, internal.heartbeats.heartbeat.beat)).toEqual([]);
});
