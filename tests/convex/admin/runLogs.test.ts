// Pruning the feeds' run logs (#146): a success goes after 7 days (#2002; it was 30) and a failure
// after 180, but a feed's newest runs and its newest success always stay, in batches, the live tick's
// first. The prune reads only rows created before a success's retention, by the index (#2002).

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { PRUNE_ORDER } from "../../../convex/admin/runLogs";
import schema from "../../../convex/schema";
import { FEED_RUN_TABLES, FEEDS, type Feed } from "../../../convex/football/feed/feedSchedule";
import { BATCH_SIZE, FAILURE_KEPT_MS, LATEST_RUNS, SUCCESS_KEPT_MS } from "../../../convex/shared/syncRuns";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { recordRun, T0, type Ran } from "../../support/convex/feeds.harness";
import { freshConvex, type TestConvex, everyJobRuns } from "../../support/convex/test.harness";

const NOW = T0;

beforeEach(() => vi.useFakeTimers());

/** A run of `feed` recorded at `ranAt`, as the clock then says, so its row is created when it ran,
 *  as a real run's is. */
function runAt(t: TestConvex, feed: Feed, ranAt: number, ran: Ran = "ok") {
  vi.setSystemTime(ranAt);
  return recordRun(t, feed, ranAt, ran);
}

/** `feed`'s newest `LATEST_RUNS` runs, a minute apart in the hour before `NOW`, each as `ran` says. */
async function recentRuns(t: TestConvex, feed: Feed, ran: Ran = "ok") {
  for (let index = LATEST_RUNS; index > 0; index -= 1) await runAt(t, feed, NOW - index * MINUTE_MS, ran);
}

/** Every run log pruned at `NOW`, each batch handing on to the next until none is left. */
async function prune(t: TestConvex) {
  vi.setSystemTime(NOW);
  await t.mutation(internal.admin.runLogs.prune, { startedAt: NOW });
  await everyJobRuns(t);
}

/** When each of `feed`'s runs still held started, oldest first. */
function ranAtOf(t: TestConvex, feed: Feed) {
  return t.run(async (ctx) => (await ctx.db.query(FEED_RUN_TABLES[feed]).collect()).map((row) => row.ranAt));
}

const recent = (ranAts: number[]) => ranAts.filter((ranAt) => ranAt > NOW - HOUR_MS);
const old = (ranAts: number[]) => ranAts.filter((ranAt) => ranAt <= NOW - HOUR_MS);

test("the prune order starts with the live tick's and names every feed once", () => {
  expect(PRUNE_ORDER[0]).toBe("sportmonksLive");
  expect([...PRUNE_ORDER].sort()).toEqual([...FEEDS].sort());
});

test("every run log the schema holds is a feed's, so none is left unwritten or never pruned (#3460)", () => {
  const isRunLog = ({ validator }: (typeof schema.tables)[keyof typeof schema.tables]) =>
    validator.kind === "object" && "ranAt" in validator.fields && "outcome" in validator.fields;
  const runLogs = Object.entries(schema.tables).flatMap(([name, table]) => (isRunLog(table) ? [name] : []));
  expect(runLogs.sort()).toEqual(Object.values(FEED_RUN_TABLES).sort());
});

test("a success is kept 7 days (#2002)", () => {
  expect(SUCCESS_KEPT_MS).toBe(7 * DAY_MS);
});

test.each(FEEDS)("a %s success older than 7 days goes; one younger stays", async (feed) => {
  const t = freshConvex();
  await runAt(t, feed, NOW - SUCCESS_KEPT_MS - 10 * DAY_MS);
  await runAt(t, feed, NOW - SUCCESS_KEPT_MS - 1);
  await runAt(t, feed, NOW - SUCCESS_KEPT_MS + DAY_MS);
  await recentRuns(t, feed);

  await prune(t);
  expect(old(await ranAtOf(t, feed))).toEqual([NOW - SUCCESS_KEPT_MS + DAY_MS]);
  expect(recent(await ranAtOf(t, feed))).toHaveLength(LATEST_RUNS);
});

test("a failure stays for 180 days, a run with one failed match counted as one", async () => {
  const t = freshConvex();
  const tooOld = NOW - FAILURE_KEPT_MS - 1;
  const keptFailure = NOW - FAILURE_KEPT_MS + DAY_MS;
  const keptMatchFailure = NOW - SUCCESS_KEPT_MS - DAY_MS;
  await runAt(t, "sportmonksLive", tooOld - 1, { error: "Sportmonks answered 503" });
  await runAt(t, "sportmonksLive", tooOld, { matchError: "Sportmonks answered 503" });
  await runAt(t, "sportmonksLive", keptFailure, { error: "Sportmonks answered 503" });
  await runAt(t, "sportmonksLive", keptMatchFailure, { matchError: "Sportmonks answered 503" });
  await recentRuns(t, "sportmonksLive");

  await prune(t);
  expect(old(await ranAtOf(t, "sportmonksLive"))).toEqual([keptFailure, keptMatchFailure]);
});

test("a feed's newest runs stay however old, failed or not", async () => {
  const t = freshConvex();
  const yearAgo = NOW - 365 * DAY_MS;
  await runAt(t, "sportmonks", yearAgo - DAY_MS);
  for (let index = 0; index < LATEST_RUNS; index += 1) await runAt(t, "sportmonks", yearAgo + index, index % 2 ? "ok" : { error: "Sportmonks answered 503" });

  await prune(t);
  expect(await ranAtOf(t, "sportmonks")).toEqual(Array.from({ length: LATEST_RUNS }, (_, index) => yearAgo + index));
});

// positionSettings.ts judges positions from the newest sync that read its starts.
test("a feed's newest success stays however old while every newer run failed", async () => {
  const t = freshConvex();
  const older = NOW - 60 * DAY_MS;
  const newestSuccess = NOW - 50 * DAY_MS;
  await runAt(t, "sportmonksPositions", older);
  await runAt(t, "sportmonksPositions", newestSuccess);
  await recentRuns(t, "sportmonksPositions", { error: "Sportmonks answered 503" });

  await prune(t);
  expect(old(await ranAtOf(t, "sportmonksPositions"))).toEqual([newestSuccess]);
});

test("an old success goes once a younger one is kept, though every newest run failed", async () => {
  const t = freshConvex();
  const youngerSuccess = NOW - SUCCESS_KEPT_MS + DAY_MS;
  await runAt(t, "sportmonksPositions", NOW - SUCCESS_KEPT_MS - DAY_MS);
  await runAt(t, "sportmonksPositions", youngerSuccess);
  await recentRuns(t, "sportmonksPositions", { error: "Sportmonks answered 503" });

  await prune(t);
  expect(old(await ranAtOf(t, "sportmonksPositions"))).toEqual([youngerSuccess]);
});

// The feeds page's last success is a run with no failed match, so one that read a failed match
// mustn't stand in for it.
test("a run with a failed match never stands in for the newest success", async () => {
  const t = freshConvex();
  const newestSuccess = NOW - 60 * DAY_MS;
  const matchFailure = NOW - 40 * DAY_MS;
  await runAt(t, "sportmonksLive", newestSuccess);
  await runAt(t, "sportmonksLive", matchFailure, { matchError: "Sportmonks answered 503" });
  await recentRuns(t, "sportmonksLive", { error: "Sportmonks answered 503" });

  await prune(t);
  expect(old(await ranAtOf(t, "sportmonksLive"))).toEqual([newestSuccess, matchFailure]);
});

test("more old runs than a batch are all pruned, batch by batch, and so is the next feed's log", async () => {
  const t = freshConvex();
  const runs = 2 * BATCH_SIZE + 1;
  const firstRun = NOW - SUCCESS_KEPT_MS - runs * HOUR_MS;
  await runAt(t, "matchStats", firstRun);
  for (let index = 0; index < runs; index += 1) {
    vi.setSystemTime(firstRun + index * HOUR_MS);
    await t.run((ctx) => ctx.db.insert("sportmonksLiveTicks", { ranAt: firstRun + index * HOUR_MS, outcome: { ok: true, matches: [] } }));
  }
  await recentRuns(t, "sportmonksLive");
  await recentRuns(t, "matchStats");

  await prune(t);
  expect(await ranAtOf(t, "sportmonksLive")).toHaveLength(LATEST_RUNS);
  expect(await ranAtOf(t, "matchStats")).toHaveLength(LATEST_RUNS);
});

// The index stops each read at the retention, so the day's young rows are never read: a row
// created inside it stays, whatever start it says it had, until a later day's prune reaches it.
test("a row created within a success's retention is never read, so it stays that day", async () => {
  const t = freshConvex();
  const ranLongAgo = NOW - SUCCESS_KEPT_MS - DAY_MS;
  vi.setSystemTime(NOW - SUCCESS_KEPT_MS + MINUTE_MS);
  await recordRun(t, "sportmonks", ranLongAgo);
  await recentRuns(t, "sportmonks");

  await prune(t);
  expect(old(await ranAtOf(t, "sportmonks"))).toEqual([ranLongAgo]);
});

test("with nothing old, nothing goes", async () => {
  const t = freshConvex();
  for (const feed of FEEDS) await recentRuns(t, feed);
  await prune(t);
  for (const feed of FEEDS) expect(await ranAtOf(t, feed)).toHaveLength(LATEST_RUNS);
});
