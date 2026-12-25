// Each feed's status row (#2500): the feeds page reads one row a feed, kept as each run is logged,
// never the feed's runs, so the minute's read stays small; what it shows is as it was when the page
// read the runs themselves (spec/15, the feeds page).

import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FEED_RUN_TABLES } from "../../../convex/football/feed/feedSchedule";
import { HOUR_MS } from "../../../convex/shared/time";
import { feedAt, recordRun, T0 } from "../../support/convex/feeds.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";

/** Every run row of the six-hourly sync deleted, as pruning would in time. */
const forgetSeasonRuns = (t: TestConvex) =>
  t.run(async (ctx) => {
    for (const row of await ctx.db.query(FEED_RUN_TABLES.sportmonks).collect()) await ctx.db.delete(row._id);
  });

test("S15.2: the page judges a feed from its status row, never reading its runs", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonks", T0);
  await recordRun(t, "sportmonks", T0 + HOUR_MS, { error: "Sportmonks answered 503" });
  const shown = await feedAt(t, "sportmonks", T0 + HOUR_MS);

  await forgetSeasonRuns(t);
  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS)).toEqual(shown);
  expect(shown).toMatchObject({ state: "failing", lastSuccessAt: T0, lastError: { at: T0 + HOUR_MS, error: "Sportmonks answered 503" } });
});

test("S15.2: a run logged by its sync's own record keeps its feed's status row", async () => {
  const t = freshConvex();
  await t.mutation(internal.football.feed.sportmonksPositionsSync.record, { competition: SCOTTISH, trigger: "manual", ranAt: T0, outcome: { ok: false, error: "the feed was down" } });

  const status = await t.run((ctx) => ctx.db.query("feedStatuses").collect());
  expect(status).toMatchObject([{ feed: "sportmonksPositions", lastRun: { ranAt: T0, failure: "the feed was down" }, lastError: { at: T0 } }]);
});

test("S15.2: a feed whose runs came before its status row is read from them, and its next run's row carries on from them", async () => {
  const t = freshConvex();
  const ok = { ok: true as const, clubs: NO_WRITES, players: NO_WRITES, fixtures: NO_WRITES, rounds: NO_WRITES, scores: { received: 0, written: 0, problems: [] } };
  await t.run(async (ctx) => {
    await ctx.db.insert("sportmonksSyncs", { competition: SCOTTISH, trigger: "cron", ranAt: T0, outcome: ok });
    await ctx.db.insert("sportmonksSyncs", { competition: SCOTTISH, trigger: "cron", ranAt: T0 + HOUR_MS, outcome: { ok: false, error: "Sportmonks answered 503" } });
  });
  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS)).toMatchObject({ state: "failing", lastSuccessAt: T0, lastError: { at: T0 + HOUR_MS } });

  await recordRun(t, "sportmonks", T0 + 2 * HOUR_MS, { error: "Sportmonks answered 502" });
  await forgetSeasonRuns(t);
  expect(await feedAt(t, "sportmonks", T0 + 2 * HOUR_MS)).toMatchObject({
    state: "failing",
    lastRunAt: T0 + 2 * HOUR_MS,
    lastSuccessAt: T0,
    lastError: { at: T0 + 2 * HOUR_MS, error: "Sportmonks answered 502" },
  });
});

const NO_WRITES = { received: 0, inserted: 0, updated: 0, marked: 0, unmarked: 0 };
