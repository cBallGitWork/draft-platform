import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { HOUR_MS } from "../../../convex/shared/time";
import { insertLockedStatus } from "../../support/convex/footballRows.harness";
import { FULL_TIME_READ, GAMEWEEK, KICKOFF, syncAt, withHullEverton } from "../../support/convex/matchStats.harness";
import type { TestConvex } from "../../support/convex/test.harness";
import { recordedGw6 } from "../../support/recorded/gw6.payloads";

// When a gameweek first went final, which a scoring fix stops reaching it at (spec/14 S14.39,
// S14.41; #3362): recorded as its last match locks, and kept if it reopens.

beforeEach(() => vi.useFakeTimers());

const finalAtOf = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.query("gameweekStarts").collect()).find((row) => row.gameweek === GAMEWEEK)?.finalAt);

/** Locks Hull v Everton, the gameweek's one match, an hour after full time. */
async function lockTheGameweek(t: TestConvex) {
  await syncAt(t, FULL_TIME_READ, recordedGw6());
  vi.advanceTimersByTime(HOUR_MS);
  await t.finishInProgressScheduledFunctions();
}

test("S14.39: the gameweek's last match to lock records the moment it went final", async () => {
  const t = await withHullEverton();
  await lockTheGameweek(t);

  expect(await finalAtOf(t)).toBe(FULL_TIME_READ + HOUR_MS);
});

test("S14.41: a gameweek that reopens and goes final again keeps the moment it first went final", async () => {
  const t = await withHullEverton();
  await lockTheGameweek(t);
  // A match rearranged into it, then locked later.
  const rearranged = 999_003;
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { fixtureId: rearranged, gameweek: GAMEWEEK, homeClubId: 901, awayClubId: 902, kickoff: KICKOFF + 2 * HOUR_MS });
    await insertLockedStatus(ctx, rearranged, Date.now());
  });

  await t.mutation(internal.migrations.gameweekFinalsBackfill.recordFinalGameweeks, {});
  expect(await finalAtOf(t)).toBe(FULL_TIME_READ + HOUR_MS);
});

test("S14.41: the backfill records a gameweek final before the lock recorded it, at its last lock, and only once", async () => {
  const t = await withHullEverton();
  await lockTheGameweek(t);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("gameweekStarts").collect()) await ctx.db.patch("gameweekStarts", row._id, { finalAt: undefined });
  });

  expect(await t.mutation(internal.migrations.gameweekFinalsBackfill.recordFinalGameweeks, {})).toBe(1);
  expect(await finalAtOf(t)).toBe(FULL_TIME_READ + HOUR_MS);
  expect(await t.mutation(internal.migrations.gameweekFinalsBackfill.recordFinalGameweeks, {})).toBe(0);
});
