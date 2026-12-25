import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { LIVE_WINDOW_MS } from "../../../convex/football/feed/dueMatches";
import { heldRecords, recordsIn, stagedGw6, stageTime, tickAt } from "../../support/convex/liveStats.harness";
import {
  FULL_TIME_READ,
  GAMEWEEK,
  HULL_EVERTON,
  heldMatch,
  KICKOFF,
  MATCH_READ,
  mergedHullEverton,
  syncAt,
  withHullEverton,
  withNoStatsOf,
} from "../../support/convex/matchStats.harness";
import { outcomesOf } from "../../support/convex/feeds.harness";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { refusedError, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

beforeEach(() => vi.useFakeTimers());

const liveAt = async (t: TestConvex, now: number) => (await t.query(internal.football.feed.sportmonksLive.live, { now })).matches;
const HULL_EVERTON_LIVE = [{ fixtureCode: HULL_EVERTON, gameweek: GAMEWEEK, kickoff: KICKOFF, competition: PREMIER_LEAGUE }];
/** The threshold lines' rows, the live tick's side feed (#522); one row a tick. */
const thresholdOutcomes = (t: TestConvex) => outcomesOf(t, "thresholdSteps");

test("a match is live from its kickoff until the window closes, and not a minute either side", async () => {
  const t = await withHullEverton();

  expect(await liveAt(t, KICKOFF - MINUTE_MS)).toEqual([]);
  expect(await liveAt(t, KICKOFF)).toEqual(HULL_EVERTON_LIVE);
  expect(await liveAt(t, KICKOFF + LIVE_WINDOW_MS - MINUTE_MS)).toEqual(HULL_EVERTON_LIVE);
  expect(await liveAt(t, KICKOFF + LIVE_WINDOW_MS)).toEqual([]);
});

test("a match read at full time stays live while a record is missing, and stops once complete", async () => {
  const t = await withHullEverton();

  await syncAt(t, FULL_TIME_READ, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));
  expect(await liveAt(t, FULL_TIME_READ + MINUTE_MS)).toEqual(HULL_EVERTON_LIVE);

  await syncAt(t, FULL_TIME_READ + MINUTE_MS, recordedGw6());
  expect(await liveAt(t, FULL_TIME_READ + 2 * MINUTE_MS)).toEqual([]);
});

test("a match the feed has dropped, or postponed out of its gameweek, is never live", async () => {
  const t = await withHullEverton();
  const patchFixture = (fields: { droppedAt?: number; kickoff?: null; gameweek?: null }) =>
    t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, fields));

  await patchFixture({ droppedAt: KICKOFF });
  expect(await liveAt(t, KICKOFF)).toEqual([]);
  await patchFixture({ droppedAt: undefined, kickoff: null, gameweek: null });
  expect(await liveAt(t, KICKOFF)).toEqual([]);
});

test("a tick before any match's line-ups are due reads no feed and records no row", async () => {
  const t = await withHullEverton();

  const { fetch, latest } = await tickAt(t, KICKOFF - LINEUPS_OUT_BEFORE_KICKOFF_MS - MINUTE_MS, stagedGw6(0));

  expect(fetch).not.toHaveBeenCalled();
  expect(latest).toBeUndefined();
});

test("a tick whose read fails is recorded and logged, writes the threshold lines no row, and the next one catches up", async () => {
  const errors = silenceConsoleError();
  const t = await withHullEverton();
  await tickAt(t, stageTime(29), stagedGw6(29));
  const before = await thresholdOutcomes(t);

  const failed = await tickAt(t, stageTime(30), stagedGw6(30), MATCH_READ);
  const error = refusedError(MATCH_READ);
  expect(failed.latest!.outcome).toEqual({ ok: false, error });
  expect(errors).toHaveBeenCalledWith(expect.stringContaining(error));
  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(29), "provisional"));
  // So the threshold lines show late beside the failure, rather than emailing it twice.
  expect(await thresholdOutcomes(t)).toEqual(before);

  await tickAt(t, stageTime(31), stagedGw6(31));
  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(31), "provisional"));
});

test("ticks missed altogether are caught up whole by the next one", async () => {
  const t = await withHullEverton();
  await tickAt(t, stageTime(10), stagedGw6(10));

  await tickAt(t, stageTime(40), stagedGw6(40));

  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(40), "provisional"));
});

test("a live write racing the sync's full-time read changes nothing", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  const before = await heldMatch(t);

  const written = await t.mutation(internal.stats.liveStats.upsertLive, {
    fixtureCode: HULL_EVERTON,
    competition: PREMIER_LEAGUE,
    readAt: FULL_TIME_READ,
    minute: null,
    records: mergedHullEverton(stagedGw6(30)),
  });

  expect(written).toMatchObject({ state: "complete", inserted: 0, updated: 0, changed: [] });
  expect(await heldMatch(t)).toEqual(before);
});
