import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { statValue } from "../../../convex/stats/matchRecords";
import {
  FULL_TIME_READ,
  HULL_EVERTON,
  heldMatch,
  mergedHullEverton,
  syncAt,
  withBelloumiGoalRemoved,
  withHullEverton,
  withNoStatsOf,
  withStatsOf,
} from "../../support/convex/matchStats.harness";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

// What a match read again before the lock writes over what it held.

beforeEach(() => vi.useFakeTimers());

test("a re-read of the same match writes nothing new, and keeps when it reached full time and completed", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());

  const run = await syncAt(t, FULL_TIME_READ + 10 * MINUTE_MS, recordedGw6());

  expect(run.outcome).toMatchObject({ matches: [{ state: "complete", inserted: 0, updated: 0, changed: [] }] });
  expect((await heldMatch(t)).status).toMatchObject({ fullTimeAt: FULL_TIME_READ, completeAt: FULL_TIME_READ });
});

// S07.3
test("a correction inside the window updates the record, and a stat taken away goes back to 0", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());

  const run = await syncAt(t, FULL_TIME_READ + HOUR_MS / 2, withBelloumiGoalRemoved(recordedGw6()));

  expect(run.outcome).toMatchObject({ matches: [{ state: "complete", inserted: 0, updated: 1, changed: [FULL_STATS.belloumi.code] }] });
  const belloumi = (await heldMatch(t)).records.get(FULL_STATS.belloumi.code)!;
  expect(statValue(belloumi, "goals_scored")).toBe(0);
  expect(belloumi.stats).not.toHaveProperty("goals_scored");
});

test("a read older than the last one written changes nothing, so a slow read never undoes a newer correction", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  await syncAt(t, FULL_TIME_READ + HOUR_MS / 2, withBelloumiGoalRemoved(recordedGw6()));

  const written = await t.mutation(internal.stats.matchStats.upsertMatch, {
    fixtureCode: HULL_EVERTON,
    competition: PREMIER_LEAGUE,
    readAt: FULL_TIME_READ + HOUR_MS / 4,
    records: mergedHullEverton(),
  });

  expect(written).toMatchObject({ inserted: 0, updated: 0, changed: [], lateCorrections: 0 });
  const held = await heldMatch(t);
  expect(statValue(held.records.get(FULL_STATS.belloumi.code)!, "goals_scored")).toBe(0);
  expect(held.status?.lastReadAt).toBe(FULL_TIME_READ + HOUR_MS / 2);
});

/** Gameweek 6 with Coyle's stats not yet sent, so the match stays provisional
 *  across both reads and only the one man's record can change. */
const provisional = () => withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code);
const { mcBurnie } = FULL_STATS;

test("a record whose only change is that his stats have come, none of them new, is written", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, withNoStatsOf(provisional(), mcBurnie.code));
  const held = (await heldMatch(t)).records.get(mcBurnie.code)!;
  expect(held.arrived).toEqual({ fpl: false, pl: false });

  // His first word is a nought, which changes no stat.
  const run = await syncAt(t, FULL_TIME_READ + 10 * MINUTE_MS, withStatsOf(provisional(), mcBurnie.code, { minutes: 0 }));

  expect(run.outcome).toMatchObject({ matches: [{ state: "provisional", inserted: 0, updated: 1, changed: [mcBurnie.code] }] });
  const row = (await heldMatch(t)).records.get(mcBurnie.code)!;
  expect(row.arrived).toEqual({ fpl: true, pl: true });
});
