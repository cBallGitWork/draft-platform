import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FPL_BOOTSTRAP_URL, fplLiveUrl } from "../../../convex/football/football";
import { LIVE_WINDOW_MS } from "../../../convex/shared/dueMatches";
import { heldRecords, recordsIn, stagedGw6, stageTime, tickAt } from "../../support/convex/liveStats.harness";
import {
  FULL_TIME_READ,
  GAMEWEEK,
  HULL_EVERTON,
  heldMatch,
  KICKOFF,
  mergedHullEverton,
  syncAt,
  withHullEverton,
  withPlReadEmpty,
} from "../../support/convex/matchStats.harness";
import { outcomesOf } from "../../support/convex/feeds.harness";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { refusedError, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

beforeEach(() => vi.useFakeTimers());

const liveAt = async (t: TestConvex, now: number) => (await t.query(internal.stats.liveStats.due, { now })).live;
const HULL_EVERTON_LIVE = [{ fixtureCode: HULL_EVERTON, gameweek: GAMEWEEK }];
/** The live tick's two side feeds' rows (#522). */
const sideOutcomes = async (t: TestConvex) => ({ teamStats: await outcomesOf(t, "teamStats"), thresholdSteps: await outcomesOf(t, "thresholdSteps") });

test("a match is live from its kickoff until the window closes, and not a minute either side", async () => {
  const t = await withHullEverton();

  expect(await liveAt(t, KICKOFF - MINUTE_MS)).toEqual([]);
  expect(await liveAt(t, KICKOFF)).toEqual(HULL_EVERTON_LIVE);
  expect(await liveAt(t, KICKOFF + LIVE_WINDOW_MS - MINUTE_MS)).toEqual(HULL_EVERTON_LIVE);
  expect(await liveAt(t, KICKOFF + LIVE_WINDOW_MS)).toEqual([]);
});

test("a match read at full time stays live while a record is missing, and stops once complete", async () => {
  const t = await withHullEverton();

  await syncAt(t, FULL_TIME_READ, withPlReadEmpty(recordedGw6(), FULL_STATS.coyle.pl));
  expect(await liveAt(t, FULL_TIME_READ + MINUTE_MS)).toEqual(HULL_EVERTON_LIVE);

  await syncAt(t, FULL_TIME_READ + MINUTE_MS, recordedGw6());
  expect(await liveAt(t, FULL_TIME_READ + 2 * MINUTE_MS)).toEqual([]);
});

test("a match the feed has dropped, or postponed out of its gameweek, is never live", async () => {
  const t = await withHullEverton();
  const patchFixture = (fields: { droppedAt?: number; gameweek?: null }) =>
    t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, fields));

  await patchFixture({ droppedAt: KICKOFF });
  expect(await liveAt(t, KICKOFF)).toEqual([]);
  await patchFixture({ droppedAt: undefined, gameweek: null });
  expect(await liveAt(t, KICKOFF)).toEqual([]);
});

test("a tick outside every match window reads no feed and records no row", async () => {
  const t = await withHullEverton();

  // Before the hour in which its team sheets are read (liveStats.teamSheets.test.ts).
  const { fetch, latest } = await tickAt(t, KICKOFF - LINEUPS_OUT_BEFORE_KICKOFF_MS - MINUTE_MS, stagedGw6(0));

  expect(fetch).not.toHaveBeenCalled();
  expect(latest).toBeUndefined();
});

test("a failed tick is recorded and logged, and the next one catches up", async () => {
  const errors = silenceConsoleError();
  const t = await withHullEverton();
  await tickAt(t, stageTime(29), stagedGw6(29));

  const failed = await tickAt(t, stageTime(30), stagedGw6(30), fplLiveUrl(GAMEWEEK));
  const error = refusedError(fplLiveUrl(GAMEWEEK));
  expect(failed.latest.outcome).toEqual({
    ok: true,
    matches: [{ fixtureCode: HULL_EVERTON, ok: false, error }],
    scores: { received: 0, written: 0, problems: [] },
  });
  expect(errors).toHaveBeenCalledWith(`gameweek ${GAMEWEEK}'s reads failed: ${error}`);
  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(29), "provisional"));

  await tickAt(t, stageTime(31), stagedGw6(31));
  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(31), "provisional"));
});

test("a tick that reads no match, its gameweek's reads failed, writes the side feeds no row, so they show late beside it", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  await tickAt(t, stageTime(29), stagedGw6(29));
  const before = await sideOutcomes(t);

  const failed = await tickAt(t, stageTime(30), stagedGw6(30), fplLiveUrl(GAMEWEEK));

  expect(failed.latest.outcome).toMatchObject({ matches: [{ fixtureCode: HULL_EVERTON, ok: false }] });
  expect(await sideOutcomes(t)).toEqual(before);
});

test("a tick that reads one gameweek while another's reads fail puts the failed gameweek's matches on the side feeds' rows (#883)", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  const otherGameweek = GAMEWEEK + 1;
  const otherMatch = HULL_EVERTON + 1;
  await t.run(async (ctx) => {
    const held = (await ctx.db.query("fixtures").unique())!;
    await ctx.db.insert("fixtures", { code: otherMatch, gameweek: otherGameweek, homeClubCode: held.homeClubCode, awayClubCode: held.awayClubCode, kickoff: KICKOFF });
  });
  const failed = { fixtureCode: otherMatch, ok: false, error: refusedError(fplLiveUrl(otherGameweek)) };

  await tickAt(t, stageTime(30), stagedGw6(30), fplLiveUrl(otherGameweek));

  const sides = await sideOutcomes(t);
  expect(sides.teamStats.at(-1)).toEqual({ ok: true, matches: expect.arrayContaining([failed, { fixtureCode: HULL_EVERTON, ok: true }]) });
  expect(sides.thresholdSteps.at(-1)).toEqual({ ok: true, matches: expect.arrayContaining([failed]) });
});

test("a tick whose first read fails is recorded failed whole, and the next one catches up", async () => {
  silenceConsoleError();
  const t = await withHullEverton();

  const failed = await tickAt(t, stageTime(10), stagedGw6(10), FPL_BOOTSTRAP_URL);
  expect(failed.latest.outcome).toEqual({ ok: false, error: refusedError(FPL_BOOTSTRAP_URL) });
  expect((await heldMatch(t)).records.size).toBe(0);

  await tickAt(t, stageTime(11), stagedGw6(11));
  expect(await heldRecords(t)).toEqual(recordsIn(stagedGw6(11), "provisional"));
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
