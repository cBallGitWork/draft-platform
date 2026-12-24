import { v, type VFloat64 } from "convex/values";
import { FEEDS, lateAfterSetting, type Feed, type LateAfterSetting } from "../football/feed/feedSchedule";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { adminOf, refuse } from "../shared/leagueAccess";
import { savedSetting, saveSetting } from "../shared/platformSettingRows";
import { HOUR_MS, MINUTE_MS } from "../shared/time";
import { FIRST_PLATFORM_SETTINGS, settingFewest, settingRefusals, type PlatformSettings, type SettingName } from "./platformSettingDefaults";

// The platform's own settings, one row each, the admin's to change on his dashboard (spec/15,
// #1555). The internal setSettings sets any of them, for tests and the command line.
// The defaults and refusals live in platformSettingDefaults.ts, which the browser's preview reads.

export type { PlatformSettings };

/** The settings that are numbers. */
const NAMES = Object.keys(settingRefusals) as SettingName[];

const platformSettings = v.object({
  statCorrectionWindowMinutes: v.number(),
  dubiousGoalsLockHours: v.number(),
  scoutsPerTeam: v.number(),
  matchdayHoursBefore: v.number(),
  matchdayHoursAfter: v.number(),
  ...(Object.fromEntries(FEEDS.map((feed) => [lateAfterSetting(feed), v.number()])) as Record<LateAfterSetting, VFloat64<number>>),
  showPlayerPhotos: v.boolean(),
});

/** Every platform setting, the admin's or the default, for his dashboard. */
export const settings = query({
  args: {},
  returns: platformSettings,
  handler: async (ctx): Promise<PlatformSettings> => {
    await adminOf(ctx);
    const values = await Promise.all(NAMES.map((name) => valueOf(ctx, name)));
    return { ...Object.fromEntries(NAMES.map((name, i) => [name, values[i]])), showPlayerPhotos: await showPlayerPhotos(ctx) } as PlatformSettings;
  },
});

/** Saves every platform setting from the admin's dashboard; one refused saves none. A lock
 *  already scheduled reads the window again when it fires, and a scout already out stays out. */
export const save = mutation({
  // The photos switch and the dubious goals lock optional, so a save sent before each came still works.
  args: { ...platformSettings.fields, showPlayerPhotos: v.optional(v.boolean()), dubiousGoalsLockHours: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, values) => {
    await adminOf(ctx);
    await saveAll(ctx, values);
    return null;
  },
});

/** The stat-correction window in milliseconds: the admin's setting, or the default. */
export async function statCorrectionWindowMs(ctx: QueryCtx): Promise<number> {
  return (await valueOf(ctx, "statCorrectionWindowMinutes")) * MINUTE_MS;
}

/** How long after full time a match with a dubious goal waits for the admin, in milliseconds (`S24.22`):
 *  his setting, or the default. */
export async function dubiousGoalsLockMs(ctx: QueryCtx): Promise<number> {
  return (await valueOf(ctx, "dubiousGoalsLockHours")) * HOUR_MS;
}

/** The longest any match whose men's stats are all in waits after full time to lock, in milliseconds. */
export async function longestLockWaitMs(ctx: QueryCtx): Promise<number> {
  return Math.max(await statCorrectionWindowMs(ctx), await dubiousGoalsLockMs(ctx));
}

/** How many scouts each team has: the admin's setting, or the default. */
export function scoutsPerTeam(ctx: QueryCtx): Promise<number> {
  return valueOf(ctx, "scoutsPerTeam");
}

/** Sets any of the settings, as `save` does without the admin, for tests and the command line
 *  (`npx convex run admin/platformSettings:setSettings '{"scoutsPerTeam": 2}'`). */
export const setSettings = internalMutation({
  args: platformSettings.partial().fields,
  returns: v.null(),
  handler: async (ctx, values) => {
    await saveAll(ctx, values);
    return null;
  },
});

/** How long matchday mode runs before a matchday's first kickoff and after its last final whistle,
 *  in milliseconds: the admin's settings, or the defaults. */
export async function matchdayMargins(ctx: QueryCtx): Promise<{ beforeMs: number; afterMs: number }> {
  const [before, after] = await Promise.all([valueOf(ctx, "matchdayHoursBefore"), valueOf(ctx, "matchdayHoursAfter")]);
  return { beforeMs: before * HOUR_MS, afterMs: after * HOUR_MS };
}

/** Each feed's expected gap in milliseconds, past which it is late (S15.10): the admin's setting,
 *  or the default. */
export async function lateAfterMsOf(ctx: QueryCtx): Promise<Record<Feed, number>> {
  const minutes = await Promise.all(FEEDS.map((feed) => valueOf(ctx, lateAfterSetting(feed))));
  return Object.fromEntries(FEEDS.map((feed, i) => [feed, minutes[i] * MINUTE_MS])) as Record<Feed, number>;
}

/** Whether cards show Sportmonks' photos: the admin's setting, or on (S12.46). */
export async function showPlayerPhotos(ctx: QueryCtx): Promise<boolean> {
  return (await savedSetting(ctx, "showPlayerPhotos")) ?? FIRST_PLATFORM_SETTINGS.showPlayerPhotos;
}

/** Checks every number before setting any, so a refusal sets nothing. */
async function saveAll(ctx: MutationCtx, { showPlayerPhotos, ...numbers }: Partial<PlatformSettings>) {
  const entries = Object.entries(numbers) as [SettingName, number][];
  for (const [name, value] of entries) if (!Number.isInteger(value) || value < settingFewest(name)) refuse(settingRefusals[name](value));
  for (const [name, value] of entries) await saveSetting(ctx, name, value);
  if (showPlayerPhotos !== undefined) await saveSetting(ctx, "showPlayerPhotos", showPlayerPhotos);
}

/** The admin's setting, or the default, never under its fewest: an expected gap of 0 saved before
 *  #2872 refused it reads as 1 minute (#2933). */
async function valueOf(ctx: QueryCtx, name: SettingName): Promise<number> {
  return Math.max((await savedSetting(ctx, name)) ?? FIRST_PLATFORM_SETTINGS[name], settingFewest(name));
}
