// The stat-correction window and matchday mode's hours, the admin's to set (spec/07, spec/12,
// spec/15). How the lock reads the window: tests/convex/stats/matchStats.lock.test.ts.

import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { FIRST_PLATFORM_SETTINGS, settingRefusals } from "../../../convex/admin/platformSettingDefaults";
import { lateAfterMsOf, matchdayMargins, scoutsPerTeam, showPlayerPhotos, statCorrectionWindowMs } from "../../../convex/admin/platformSettings";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN, COMMISSIONER, actingAs } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { expectRefused, freshConvex } from "../../support/convex/test.harness";

const CHANGED = { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 90, scoutsPerTeam: 2, matchdayHoursBefore: 4, matchdayHoursAfter: 0 };

test("a window set again replaces the one set before", async () => {
  const t = freshConvex();
  for (const minutes of [30, 90]) await t.mutation(internal.admin.platformSettings.setSettings, { statCorrectionWindowMinutes: minutes });

  expect(await t.run((ctx) => statCorrectionWindowMs(ctx))).toBe(90 * MINUTE_MS);
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toHaveLength(1);
});

test.each([-1, 1.5])("a window of %s minutes is refused", async (minutes) => {
  const t = freshConvex();
  await expect(t.mutation(internal.admin.platformSettings.setSettings, { statCorrectionWindowMinutes: minutes })).rejects.toThrow(
    settingRefusals.statCorrectionWindowMinutes(minutes),
  );
});

// League home's matchday mode (spec/12): "hours the site can tune".
test("matchday mode runs 3 hours before and 2 after until set, then the hours set, one row each", async () => {
  const t = freshConvex();
  expect(await t.run((ctx) => matchdayMargins(ctx))).toEqual({ beforeMs: 3 * HOUR_MS, afterMs: 2 * HOUR_MS });

  for (const before of [4, 1]) await t.mutation(internal.admin.platformSettings.setSettings, { matchdayHoursBefore: before, matchdayHoursAfter: 0 });
  expect(await t.run((ctx) => matchdayMargins(ctx))).toEqual({ beforeMs: HOUR_MS, afterMs: 0 });
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toHaveLength(2);
});

test("matchday hours of 1.5 are refused, and nothing is set", async () => {
  const t = freshConvex();
  await expect(t.mutation(internal.admin.platformSettings.setSettings, { matchdayHoursBefore: 3, matchdayHoursAfter: 1.5 })).rejects.toThrow(
    "hours after are a whole number, 0 or more, not 1.5",
  );
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toEqual([]);
});

// The admin's dashboard (#1555): every setting shown, the defaults until set, and saved together.
test("the dashboard shows the defaults until set, then what the admin saved, which the rest of the site reads", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  expect(await admin.query(api.admin.platformSettings.settings, {})).toMatchObject({
    statCorrectionWindowMinutes: 60,
    scoutsPerTeam: 3,
    matchdayHoursBefore: 3,
    matchdayHoursAfter: 2,
  });

  await admin.mutation(api.admin.platformSettings.save, CHANGED);
  expect(await admin.query(api.admin.platformSettings.settings, {})).toEqual(CHANGED);
  expect(await t.run((ctx) => statCorrectionWindowMs(ctx))).toBe(90 * MINUTE_MS);
  expect(await t.run((ctx) => scoutsPerTeam(ctx))).toBe(2);
  expect(await t.run((ctx) => matchdayMargins(ctx))).toEqual({ beforeMs: 4 * HOUR_MS, afterMs: 0 });
});

test("one value refused saves none of them, and says which", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await expectRefused(admin.mutation(api.admin.platformSettings.save, { ...CHANGED, scoutsPerTeam: -1 }), settingRefusals.scoutsPerTeam(-1));
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toEqual([]);
});

// Craig on #2872: an expected gap is at least 1 minute; 0 would make its feed Late at once.
test.each([0, -1, 1.5])("S15.14: an expected gap of %s minutes is refused, and nothing is set", async (minutes) => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  const refused = settingRefusals.sportmonksLateAfterMinutes(minutes);
  expect(refused).toContain(`whole number of minutes, 1 or more, not ${minutes}`);
  await expectRefused(admin.mutation(api.admin.platformSettings.save, { ...CHANGED, sportmonksLateAfterMinutes: minutes }), refused);
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toEqual([]);
});

test("S15.14: an expected gap of 1 minute is kept", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await admin.mutation(api.admin.platformSettings.save, { ...CHANGED, sportmonksLateAfterMinutes: 1 });
  expect((await admin.query(api.admin.platformSettings.settings, {})).sportmonksLateAfterMinutes).toBe(1);
});

// #2933: a 0 saved before #2872's refusal reads as 1 minute, so its feed isn't Late at once and
// the dashboard can save again.
test("S15.10: an expected gap of 0 saved before the refusal reads as 1 minute", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await t.run((ctx) => saveSetting(ctx, "sportmonksLateAfterMinutes", 0));
  expect((await t.run((ctx) => lateAfterMsOf(ctx))).sportmonks).toBe(MINUTE_MS);
  const shown = await admin.query(api.admin.platformSettings.settings, {});
  expect(shown.sportmonksLateAfterMinutes).toBe(1);
  await admin.mutation(api.admin.platformSettings.save, shown);
});

test("the settings are the admin's alone to read and save", async () => {
  const t = freshConvex();
  vi.stubEnv("ADMIN_EMAIL", ADMIN);
  const commissioner = await actingAs(t, COMMISSIONER);
  await expectRefused(commissioner.query(api.admin.platformSettings.settings, {}), refusals.notAdmin);
  await expectRefused(commissioner.mutation(api.admin.platformSettings.save, CHANGED), refusals.notAdmin);
  expect(await t.run((ctx) => ctx.db.query("platformSettings").collect())).toEqual([]);
});

test("S12.46: player photos are on until the admin turns them off, and saved with the rest", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  const shown = async () => [(await admin.query(api.admin.platformSettings.settings, {})).showPlayerPhotos, await t.run((ctx) => showPlayerPhotos(ctx))];
  expect(await shown()).toEqual([true, true]);

  await admin.mutation(api.admin.platformSettings.save, { ...CHANGED, showPlayerPhotos: false });
  expect(await shown()).toEqual([false, false]);
});

test("S12.46: a refused number leaves the photos switch as it was", async () => {
  const t = freshConvex();
  const admin = await asAdmin(t);
  await expectRefused(admin.mutation(api.admin.platformSettings.save, { ...CHANGED, scoutsPerTeam: -1, showPlayerPhotos: false }), settingRefusals.scoutsPerTeam(-1));
  expect(await t.run((ctx) => showPlayerPhotos(ctx))).toBe(true);
});
