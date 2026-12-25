// Each competition's booking limits, the admin's to edit (spec/05 S05.60; Craig, 25 Dec 2026, on
// #2671: "the Premier League's real ones, 5, 10 and 15 bookings, held as data the admin can edit").

import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { bookingLimitRefusals, type BookingLimit } from "../../../convex/admin/bookingLimitDefaults";
import { bookingLimitsOf } from "../../../convex/admin/bookingLimits";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE_TITLE } from "../../../src/competition/words";
import { ADMIN, COMMISSIONER, actingAs } from "../../support/convex/leagues.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { expectRefused, freshConvex } from "../../support/convex/test.harness";

const PREMIER_LEAGUE_LIMITS: BookingLimit[] = [
  { bookings: 5, banMatches: 1, byClubMatch: 19 },
  { bookings: 10, banMatches: 2, byClubMatch: 32 },
  { bookings: 15, banMatches: 3 },
];
const CHANGED: BookingLimit[] = [
  { bookings: 4, banMatches: 1, byClubMatch: 20 },
  { bookings: 8, banMatches: 2 },
];

test("S05.60: before the admin edits them, the Premier League has its own three limits and another competition none", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  expect(await admin.query(api.admin.bookingLimits.limits, {})).toEqual(
    expect.arrayContaining([
      { competition: PREMIER_LEAGUE, name: PREMIER_LEAGUE_TITLE, limits: PREMIER_LEAGUE_LIMITS },
      { competition: SCOTTISH, name: "Scottish Premiership", limits: [] },
    ]),
  );
  expect(await t.run((ctx) => bookingLimitsOf(ctx, PREMIER_LEAGUE))).toEqual(PREMIER_LEAGUE_LIMITS);
});

test("S05.60: limits the admin saves replace the last, for their competition alone", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  for (const limits of [PREMIER_LEAGUE_LIMITS, CHANGED]) await admin.mutation(api.admin.bookingLimits.save, { competition: PREMIER_LEAGUE, limits });

  expect(await t.run((ctx) => bookingLimitsOf(ctx, PREMIER_LEAGUE))).toEqual(CHANGED);
  expect(await t.run((ctx) => bookingLimitsOf(ctx, SCOTTISH))).toEqual([]);
  expect(await t.run((ctx) => ctx.db.query("bookingLimits").collect())).toHaveLength(1);
});

test("S05.60: a competition saved with no limits has none, not the defaults", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await admin.mutation(api.admin.bookingLimits.save, { competition: PREMIER_LEAGUE, limits: [] });
  expect(await t.run((ctx) => bookingLimitsOf(ctx, PREMIER_LEAGUE))).toEqual([]);
});

test.each([
  ["a booking count of 0", [{ bookings: 0, banMatches: 1 }], bookingLimitRefusals.notWhole(0, "bookings")],
  ["a ban of 1.5 matches", [{ bookings: 5, banMatches: 1.5 }], bookingLimitRefusals.notWhole(0, "ban")],
  ["a cut-off at match 0", [{ bookings: 5, banMatches: 1, byClubMatch: 0 }], bookingLimitRefusals.notWhole(0, "match")],
  ["a cleared box on the second limit", [{ bookings: 5, banMatches: 1, byClubMatch: 19 }, { bookings: Number.NaN, banMatches: 2 }], bookingLimitRefusals.notWhole(1, "bookings")],
  ["bookings that don't rise", [{ bookings: 5, banMatches: 1, byClubMatch: 19 }, { bookings: 5, banMatches: 2 }], bookingLimitRefusals.bookingsNotRising],
  ["cut-offs that don't rise", [{ bookings: 5, banMatches: 1, byClubMatch: 19 }, { bookings: 10, banMatches: 2, byClubMatch: 19 }], bookingLimitRefusals.matchesNotRising],
  ["an all-season limit before the last", [{ bookings: 5, banMatches: 1 }, { bookings: 10, banMatches: 2, byClubMatch: 32 }], bookingLimitRefusals.allSeasonNotLast],
])("S05.60: %s is refused, and nothing is saved", async (_, limits, refusal) => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await expectRefused(admin.mutation(api.admin.bookingLimits.save, { competition: PREMIER_LEAGUE, limits }), refusal);
  expect(await t.run((ctx) => ctx.db.query("bookingLimits").collect())).toEqual([]);
});

test("S05.60: limits for a competition Sportmonks isn't read for are refused", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await expectRefused(admin.mutation(api.admin.bookingLimits.save, { competition: 999, limits: CHANGED }), bookingLimitRefusals.noCompetition);
});

test("S05.60: the booking limits are the admin's alone to read and save", async () => {
  const t = freshConvex();
  vi.stubEnv("ADMIN_EMAIL", ADMIN);
  const commissioner = await actingAs(t, COMMISSIONER);
  await expectRefused(commissioner.query(api.admin.bookingLimits.limits, {}), refusals.notAdmin);
  await expectRefused(commissioner.mutation(api.admin.bookingLimits.save, { competition: PREMIER_LEAGUE, limits: CHANGED }), refusals.notAdmin);
  expect(await t.run((ctx) => ctx.db.query("bookingLimits").collect())).toEqual([]);
});
