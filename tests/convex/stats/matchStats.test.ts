import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { statValue } from "../../../convex/stats/matchRecords";
import {
  FULL_TIME_READ,
  HULL_EVERTON,
  heldMatch,
  MATCH_READ,
  mergedHullEverton,
  syncAt,
  withBelloumiGoalRemoved,
  withHullEverton,
  withHullEvertonLive,
  withNoStats,
  withNoStatsOf,
} from "../../support/convex/matchStats.harness";
import { premierLeagueAlone } from "../../support/convex/seasonSync.harness";
import { FULL_STATS, recordedGw6, type Gw6Payloads } from "../../support/recorded/gw6.payloads";
import { elapse, freshConvex, refusedError, silenceConsoleError } from "../../support/convex/test.harness";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

beforeEach(() => vi.useFakeTimers());

test("a finished match lands complete: a record for every named man", async () => {
  const t = await withHullEverton();

  const run = await syncAt(t, FULL_TIME_READ, recordedGw6());

  expect(run.outcome).toEqual({
    ok: true,
    matches: [
      {
        fixtureCode: HULL_EVERTON,
        ok: true,
        state: "complete",
        players: 40,
        inserted: 40,
        updated: 0,
        changed: mergedHullEverton().map((record) => record.playerCode),
        lateCorrections: 0,
      },
    ],
    waiting: [],
  });
  const { records, status } = await heldMatch(t);
  expect(status).toMatchObject({ state: "complete", fullTimeAt: FULL_TIME_READ, completeAt: FULL_TIME_READ });
  const held = [...records.values()].map(({ _id, _creationTime, competition, season, ...record }) => record);
  expect(held).toHaveLength(40);
  expect(held).toEqual(expect.arrayContaining(mergedHullEverton().map((record) => ({ ...record, state: "complete" }))));
});

test("S20.39 every match record written is the Premier League's", async () => {
  const t = await withHullEverton();

  await syncAt(t, FULL_TIME_READ, recordedGw6());

  const { records } = await heldMatch(t);
  expect(new Set([...records.values()].map(({ competition }) => competition))).toEqual(new Set([PREMIER_LEAGUE]));
});

test("each run row says whether the cron or a hand started it, and when it ran", async () => {
  const t = await withHullEverton();

  const byHand = await syncAt(t, FULL_TIME_READ, recordedGw6());
  const byCron = await syncAt(t, FULL_TIME_READ + HOUR_MS / 2, recordedGw6(), undefined, "cron");

  expect(byHand).toMatchObject({ trigger: "manual", ranAt: FULL_TIME_READ });
  expect(byCron).toMatchObject({ trigger: "cron", ranAt: FULL_TIME_READ + HOUR_MS / 2 });
});

// S07.4, S07.16
test("S07.16: a starter's record not arrived at full time is worked out, and keeps the match provisional until his own comes", async () => {
  const t = await withHullEverton();

  await syncAt(t, FULL_TIME_READ, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));

  const before = await heldMatch(t);
  expect(before.status).toMatchObject({ state: "provisional", workedOut: true });
  expect(before.status).not.toHaveProperty("completeAt");
  const coyle = before.records.get(FULL_STATS.coyle.code)!;
  expect(coyle).toMatchObject({ arrived: false, stats: expect.objectContaining({ minutes: 90, goals_conceded: 2 }) });
  expect(coyle.stats).not.toHaveProperty("won_tackle");
  expect(statValue(before.records.get(FULL_STATS.mcBurnie.code)!, "minutes")).toBe(90);
  expect([...before.records.values()].every((row) => row.state === "provisional")).toBe(true);

  await syncAt(t, FULL_TIME_READ + HOUR_MS / 2, recordedGw6());

  const after = await heldMatch(t);
  expect(after.status).toMatchObject({ state: "complete", completeAt: FULL_TIME_READ + HOUR_MS / 2 });
  expect(statValue(after.records.get(FULL_STATS.coyle.code)!, "won_tackle")).toBe(1);
});

test("S07.16: a match with no man's stats sent at full time stays provisional, each man's minutes and goals worked out", async () => {
  const t = await withHullEverton();

  await syncAt(t, FULL_TIME_READ, withNoStats(recordedGw6()));

  const { records, status } = await heldMatch(t);
  expect(status).toMatchObject({ state: "provisional", workedOut: true });
  expect(records.get(FULL_STATS.mcBurnie.code)).toMatchObject({ arrived: false, stats: expect.objectContaining({ minutes: 90, goals_scored: 0, yellow_cards: 1 }) });
  expect(records.get(FULL_STATS.belloumi.code)).toMatchObject({ arrived: false, stats: expect.objectContaining({ minutes: 26, goals_scored: 1 }) });
});

// S07.2
test("a correction after the lock changes nothing, and is recorded once for the feeds page", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await elapse(t, HOUR_MS);
  const locked = await heldMatch(t);
  expect(locked.status).toMatchObject({ state: "locked" });

  const late = FULL_TIME_READ + 2 * HOUR_MS;
  const first = await syncAt(t, late, withBelloumiGoalRemoved(recordedGw6()));
  const again = await syncAt(t, late + 2 * HOUR_MS, withBelloumiGoalRemoved(recordedGw6()));

  expect(first.outcome).toMatchObject({ matches: [{ state: "locked", inserted: 0, updated: 0, lateCorrections: 1 }] });
  expect(again.outcome).toMatchObject({ matches: [{ state: "locked", lateCorrections: 0 }] });
  const after = await heldMatch(t);
  expect(after.records).toEqual(locked.records);
  expect(after.lateCorrections).toEqual([
    expect.objectContaining({
      fixtureCode: HULL_EVERTON,
      playerCode: FULL_STATS.belloumi.code,
      seenAt: late,
      changes: [
        { stat: "goals_scored", locked: 1, sent: 0 },
      ],
    }),
  ]);
});

test("S20.50: a match locks before its correction window has passed only when told to, as test mode tells it", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());

  await t.mutation(internal.stats.matchStats.lock, { fixtureCode: HULL_EVERTON });
  expect((await heldMatch(t)).status).toMatchObject({ state: "complete" });

  const window = FIRST_PLATFORM_SETTINGS.statCorrectionWindowMinutes * MINUTE_MS;
  await t.mutation(internal.stats.matchStats.lock, { fixtureCode: HULL_EVERTON, now: FULL_TIME_READ + window });
  // It says when it really locked, never the time it was told.
  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: Date.now() });
  expect(Date.now()).toBeLessThan(FULL_TIME_READ + window);
});

test("a record Sportmonks stops sending after the lock is a gap, not a correction", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await elapse(t, HOUR_MS);

  await syncAt(t, FULL_TIME_READ + 2 * HOUR_MS, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));

  expect((await heldMatch(t)).lateCorrections).toEqual([]);
});

test("a match Sportmonks does not yet call full time waits, and nothing is written", async () => {
  const t = await withHullEverton();
  const run = await syncAt(t, FULL_TIME_READ, withHullEvertonLive(recordedGw6()));

  expect(run.outcome).toEqual({ ok: true, matches: [], waiting: [HULL_EVERTON] });
  expect((await heldMatch(t)).records.size).toBe(0);
});

test.each([
  ["Sportmonks leaves out of its answer", (payloads: Gw6Payloads): void => { payloads.match.id = 1; }, `Sportmonks sent no match ${HULL_EVERTON}`],
  ["sent with a state not seen before", (payloads: Gw6Payloads): void => { payloads.match.state_id = 99; }, `Sportmonks sent state 99 for match ${HULL_EVERTON}`],
] as const)("a match %s fails on the run row, nothing written", async (_what, change, error) => {
  silenceConsoleError();
  const t = await withHullEverton();
  const payloads = recordedGw6();
  change(payloads);

  const run = await syncAt(t, FULL_TIME_READ, payloads);

  expect(run.outcome).toEqual({ ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: false, error }], waiting: [] });
  expect((await heldMatch(t)).records.size).toBe(0);
});

test("a refused read fails the run, on its row with the URL and status, logged, and nothing is written", async () => {
  const errors = silenceConsoleError();
  const t = await withHullEverton();

  const run = await syncAt(t, FULL_TIME_READ, recordedGw6(), MATCH_READ);

  expect(run.outcome).toEqual({ ok: false, error: refusedError(MATCH_READ) });
  expect(errors).toHaveBeenCalledWith(expect.stringContaining(refusedError(MATCH_READ)));
  expect((await heldMatch(t)).records.size).toBe(0);
});

test("with no match due, no feed is read and the run is still recorded", async () => {
  const t = freshConvex();
  await premierLeagueAlone(t);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);

  await t.action(internal.football.sportmonks.sportmonksLateStats.run, { trigger: "manual" });

  expect(fetch).not.toHaveBeenCalled();
  const [run] = await t.query(internal.stats.matchStats.latest, {});
  expect(run.outcome).toEqual({ ok: true, matches: [], waiting: [] });
});
