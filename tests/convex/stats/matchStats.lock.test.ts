import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { askToStoreFinalGameweeks } from "../../../convex/stats/gameweekFinals";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { LATE_CORRECTION_WATCH_MS, LATE_READ_EVERY_MS, MATCHES_PER_RUN } from "../../../convex/stats/matchStatsDue";
import {
  FULL_TIME_READ,
  GAMEWEEK,
  HULL_EVERTON,
  heldMatch,
  KICKOFF,
  syncAt,
  withHullEverton,
  withHullEvertonLive,
  withNoStatsOf,
} from "../../support/convex/matchStats.harness";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { insertLockedStatus } from "../../support/convex/footballRows.harness";
import { elapse, freshConvex, pendingJobs, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { CURRENT_FIXTURES_MOST } from "../../../convex/football/matches/fixtures";

beforeEach(() => vi.useFakeTimers());

/** A late stats run at `time`, Sportmonks answering any read with `data`, and its run row. */
async function lateRunAnswering(t: TestConvex, time: number, data: RawFixture[]) {
  vi.setSystemTime(time);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data })));
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: "manual" });
  return (await t.query(internal.stats.matchStats.latest, {}))[0];
}

async function stateOf(t: TestConvex) {
  const { records, status } = await heldMatch(t);
  return { match: status?.state, records: new Set([...records.values()].map((row) => row.state)) };
}

test("a complete match locks an hour after full time, and not before", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());

  await elapse(t, HOUR_MS - MINUTE_MS);
  expect(await stateOf(t)).toEqual({ match: "complete", records: new Set(["complete"]) });

  await elapse(t, MINUTE_MS);
  expect(await stateOf(t)).toEqual({ match: "locked", records: new Set(["locked"]) });
  expect((await heldMatch(t)).status).toMatchObject({ lockedAt: FULL_TIME_READ + HOUR_MS });
});

test("a match's lock asks for its players' stars to be worked out again (#11)", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  expect(await pendingJobs(t, internal.stars.starsRefresh.refreshMatch)).toHaveLength(0);

  vi.advanceTimersByTime(HOUR_MS);
  await t.finishInProgressScheduledFunctions();

  expect((await pendingJobs(t, internal.stars.starsRefresh.refreshMatch)).map((job) => job.args[0])).toEqual([{ fixtureCode: HULL_EVERTON }]);
});

/** Another match in Hull v Everton's gameweek, locked or still to play: added after the full-time
 *  read, which would otherwise try to read it from the recorded feeds that don't hold it. */
const OTHER_MATCH = 999_002;
async function withOtherMatch(t: TestConvex, locked: boolean) {
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code: OTHER_MATCH, gameweek: GAMEWEEK, homeClubCode: 901, awayClubCode: 902, kickoff: KICKOFF });
    if (locked) await insertLockedStatus(ctx, OTHER_MATCH, KICKOFF);
  });
}

// #1547: a Saturday's earlier locks would only have every league walk its season for nothing.
test("a lock with another match in its gameweek still to lock asks no league to store, though its stars are still asked for", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await withOtherMatch(t, false);

  vi.advanceTimersByTime(HOUR_MS);
  await t.finishInProgressScheduledFunctions();

  expect((await heldMatch(t)).status).toMatchObject({ state: "locked" });
  expect(await pendingJobs(t, internal.table.finalScores.storeEveryLeague)).toHaveLength(0);
  expect(await pendingJobs(t, internal.stats.teamSeasonStats.storeEveryLeague)).toHaveLength(0);
  // S09.17: Away mode set to end after the gameweek waits for its last match.
  expect(await pendingJobs(t, internal.lineup.autoTeam.endEveryLeague)).toHaveLength(0);
  expect(await pendingJobs(t, internal.stars.starsRefresh.refreshMatch)).toHaveLength(1);
});

test("the gameweek's last match to lock asks the table and the stat race to store, once each", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await withOtherMatch(t, true);

  vi.advanceTimersByTime(HOUR_MS);
  await t.finishInProgressScheduledFunctions();

  expect(await pendingJobs(t, internal.table.finalScores.storeEveryLeague)).toHaveLength(1);
  expect(await pendingJobs(t, internal.stats.teamSeasonStats.storeEveryLeague)).toHaveLength(1);
  // S09.17: and Away mode set to end after it to go off.
  expect((await pendingJobs(t, internal.lineup.autoTeam.endEveryLeague)).map((job) => job.args[0])).toEqual([{ gameweek: GAMEWEEK }]);

  // Asked again once it is final, as a gap filling or a match moved does, the leagues store again but no switch is looked for.
  await t.run((ctx) => askToStoreFinalGameweeks(ctx, [GAMEWEEK]));
  expect(await pendingJobs(t, internal.table.finalScores.storeEveryLeague)).toHaveLength(2);
  expect(await pendingJobs(t, internal.lineup.autoTeam.endEveryLeague)).toHaveLength(1);
});

test("a match read every ten minutes still locks an hour after the first read found full time", async () => {
  const t = await withHullEverton();
  const readEvery = 10 * MINUTE_MS;
  for (let read = FULL_TIME_READ; read < FULL_TIME_READ + HOUR_MS; read += readEvery) {
    if (read > FULL_TIME_READ) await elapse(t, readEvery);
    await syncAt(t, read, recordedGw6());
  }

  await elapse(t, readEvery);

  expect((await heldMatch(t)).status).toMatchObject({
    state: "locked",
    fullTimeAt: FULL_TIME_READ,
    lockedAt: FULL_TIME_READ + HOUR_MS,
  });
});

test("a complete match read again before its lock schedules no second lock", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await elapse(t, 10 * MINUTE_MS);
  await syncAt(t, FULL_TIME_READ + 10 * MINUTE_MS, recordedGw6());

  expect(await pendingJobs(t)).toHaveLength(1);
});

// S07.2
test("a record still missing at the hour keeps the match provisional, and it locks an hour after it arrives", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));
  await elapse(t, HOUR_MS + MINUTE_MS);
  expect(await stateOf(t)).toEqual({ match: "provisional", records: new Set(["provisional"]) });

  const arrived = FULL_TIME_READ + 90 * MINUTE_MS;
  await syncAt(t, arrived, recordedGw6());
  await elapse(t, HOUR_MS - MINUTE_MS);
  expect(await stateOf(t)).toEqual({ match: "complete", records: new Set(["complete"]) });

  await elapse(t, MINUTE_MS);
  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: arrived + HOUR_MS });
});

test("a match whose record goes missing again before the lock is provisional again, and locks an hour after it is back", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await syncAt(t, FULL_TIME_READ + 10 * MINUTE_MS, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));
  await elapse(t, HOUR_MS);
  expect((await heldMatch(t)).status).toMatchObject({ state: "provisional" });
  expect((await heldMatch(t)).status).not.toHaveProperty("completeAt");

  const back = FULL_TIME_READ + 2 * HOUR_MS;
  await syncAt(t, back, recordedGw6());
  await elapse(t, HOUR_MS);

  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: back + HOUR_MS });
});

test("the window is the admin's setting", async () => {
  const t = await withHullEverton();
  await t.mutation(internal.admin.platformSettings.setSettings, { statCorrectionWindowMinutes: 30 });
  await syncAt(t, FULL_TIME_READ, recordedGw6());

  await elapse(t, 30 * MINUTE_MS);

  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: FULL_TIME_READ + 30 * MINUTE_MS });
});

test("a window changed after the lock was scheduled is read again when the lock fires", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await t.mutation(internal.admin.platformSettings.setSettings, { statCorrectionWindowMinutes: 90 });

  await elapse(t, HOUR_MS);
  expect(await stateOf(t)).toMatchObject({ match: "complete" });

  await elapse(t, 30 * MINUTE_MS);
  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: FULL_TIME_READ + 90 * MINUTE_MS });
});

test("a match is due 105 minutes after kickoff, the soonest it can reach full time, and not before", async () => {
  const t = await withHullEverton();
  const due = async (now: number) => (await t.query(internal.stats.matchStatsDue.due, { now, competition: PREMIER_LEAGUE })).matches;

  expect(await due(KICKOFF + 105 * MINUTE_MS - 1)).toEqual([]);
  expect(await due(KICKOFF + 105 * MINUTE_MS)).toEqual([{ fixtureCode: HULL_EVERTON, gameweek: GAMEWEEK }]);
});

test("a match the six-hourly read has marked dropped is not due", async () => {
  const t = await withHullEverton();
  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").unique())!;
    await ctx.db.patch("fixtures", fixture._id, { droppedAt: KICKOFF });
  });

  expect((await t.query(internal.stats.matchStatsDue.due, { now: FULL_TIME_READ, competition: PREMIER_LEAGUE })).matches).toEqual([]);
});

test("a locked match is read again now and then for late corrections, until the watch ends", async () => {
  const t = await withHullEverton();
  const due = async (now: number) => (await t.query(internal.stats.matchStatsDue.due, { now, competition: PREMIER_LEAGUE })).matches.length;
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await elapse(t, HOUR_MS);
  const lockedAt = FULL_TIME_READ + HOUR_MS;

  expect(await due(lockedAt)).toBe(1);
  const lateRead = lockedAt + HOUR_MS;
  await syncAt(t, lateRead, recordedGw6());
  expect(await due(lateRead + LATE_READ_EVERY_MS - 1)).toBe(0);
  expect(await due(lateRead + LATE_READ_EVERY_MS)).toBe(1);
  expect(await due(lockedAt + LATE_CORRECTION_WATCH_MS)).toBe(0);
});

test("a run takes due matches never tried oldest first, a gameweek's worth at most", async () => {
  const t = freshConvex();
  const count = MATCHES_PER_RUN + 2;
  await t.run(async (ctx) => {
    for (let index = 0; index < count; index += 1) {
      const kickoff = KICKOFF + (count - index) * MINUTE_MS;
      await ctx.db.insert("fixtures", { code: index + 1, gameweek: GAMEWEEK, homeClubCode: 1, awayClubCode: 2, kickoff });
    }
  });

  const { matches: due } = await t.query(internal.stats.matchStatsDue.due, { now: FULL_TIME_READ + HOUR_MS, competition: PREMIER_LEAGUE });

  expect(due.map((match) => match.fixtureCode)).toEqual(
    Array.from({ length: MATCHES_PER_RUN }, (_, index) => count - index),
  );
});

test(`past seasons' dropped matches aren't read, and more than ${CURRENT_FIXTURES_MOST} current ones fail loudly`, async () => {
  const t = freshConvex();
  /** `count` matches past full time, codes from `firstCode`, dropped when `droppedAt` is given. */
  const holdPastMatches = (count: number, firstCode: number, droppedAt?: number) =>
    t.run(async (ctx) => {
      for (let index = 0; index < count; index += 1) {
        await ctx.db.insert("fixtures", { code: firstCode + index, gameweek: GAMEWEEK, homeClubCode: 1, awayClubCode: 2, kickoff: KICKOFF, droppedAt });
      }
    });
  const dueCount = async () => (await t.query(internal.stats.matchStatsDue.due, { now: FULL_TIME_READ, competition: PREMIER_LEAGUE })).matches.length;

  await holdPastMatches(CURRENT_FIXTURES_MOST, 1, KICKOFF);
  await holdPastMatches(CURRENT_FIXTURES_MOST, 10_000);
  expect(await dueCount()).toBe(MATCHES_PER_RUN);

  await holdPastMatches(1, 20_000);
  await expect(dueCount()).rejects.toThrow(`More than ${CURRENT_FIXTURES_MOST} matches are held as current`);
});

test.each([
  ["fails", "failed", (): RawFixture[] => []],
  [
    "waits",
    "waiting",
    (codes: number[]): RawFixture[] => codes.map((code) => ({ ...withHullEvertonLive(recordedGw6()).match, id: code })),
  ],
] as const)("a run's worth of older matches that %s every run keeps no newer match from being read", async (_what, stuckAs, sentFor) => {
  const t = await withHullEverton();
  const logged = silenceConsoleError();
  // Older than Hull v Everton; Sportmonks' answer leaves each out (so it fails) or has it not over.
  const stuck = Array.from({ length: MATCHES_PER_RUN + 1 }, (_, index) => index + 1);
  await t.run(async (ctx) => {
    for (const code of stuck) {
      await ctx.db.insert("fixtures", { code, gameweek: GAMEWEEK, homeClubCode: 1, awayClubCode: 2, kickoff: KICKOFF - code * MINUTE_MS });
    }
  });
  const tried = new Map<number, string>();
  const run = async (time: number) => {
    const { outcome } = await lateRunAnswering(t, time, [recordedGw6().match, ...sentFor(stuck)]);
    if (!outcome.ok) throw new Error(outcome.error);
    for (const match of outcome.matches) tried.set(match.fixtureCode, match.ok ? match.state : "failed");
    for (const fixtureCode of outcome.waiting) tried.set(fixtureCode, "waiting");
  };

  const secondRun = FULL_TIME_READ + 10 * MINUTE_MS;
  await run(FULL_TIME_READ);
  await run(secondRun);

  expect((await heldMatch(t)).status).toMatchObject({ state: "complete", fullTimeAt: secondRun });
  expect(Object.fromEntries(tried)).toEqual({
    ...Object.fromEntries(stuck.map((code) => [code, stuckAs])),
    [HULL_EVERTON]: "complete",
  });
  // Only a match that fails is logged; one that waits is not. (The stuck matches' clubs aren't held, so their commentary's own failure is logged.)
  if (stuckAs === "failed") {
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("Sportmonks sent no match 1"));
  } else {
    expect(logged).not.toHaveBeenCalledWith(expect.stringContaining("late stats failed"));
  }
});
