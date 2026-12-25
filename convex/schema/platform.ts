import { defineTable } from "convex/server";
import { v } from "convex/values";
import { approveMode } from "./positions";
import { FEEDS, lateAfterSetting } from "../football/feed/feedSchedule";

// The platform's own settings, the admin's to change (spec/15; admin/platformSettings.ts): every
// platform-wide setting lives here, one row per setting (#200), so none gets a table of its own. A
// league's rules are never here. Positions from starts' settings (spec/06) moved here from their
// own one-row table, positionSettings, which goes once positions/positionSettingsMove.ts has run.

/** A setting on the admin's dashboard form (spec/15). */
export const platformSettingName = v.union(
  v.literal("statCorrectionWindowMinutes"),
  v.literal("dubiousGoalsLockHours"),
  v.literal("scoutsPerTeam"),
  v.literal("matchdayHoursBefore"),
  v.literal("matchdayHoursAfter"),
  /** Each feed's expected gap in minutes, past which it is late (S15.10). */
  ...FEEDS.map((feed) => v.literal(lateAfterSetting(feed))),
);

/** How many starts in a row elsewhere flag a position from starts, and remove it (spec/06). */
const positionsThresholdName = v.union(v.literal("positionsFlagAfter"), v.literal("positionsRemoveAfter"));

/** One of a competition's booking limits (spec/05 S05.60): `bookings` bring a ban of `banMatches`
 *  when reached by the club's `byClubMatch`th league match, or at any point in the season with none. */
export const bookingLimit = v.object({ bookings: v.number(), banMatches: v.number(), byClubMatch: v.optional(v.number()) });

export const platformTables = {
  /** Each competition's booking limits as the admin saved them, a row a competition; one with no
   *  row has its defaults (admin/bookingLimitDefaults.ts). */
  bookingLimits: defineTable({ competition: v.number(), limits: v.array(bookingLimit) }).index("by_competition", ["competition"]),
  platformSettings: defineTable(
    v.union(
      v.object({ name: v.union(platformSettingName, positionsThresholdName), value: v.number() }),
      /** Whether positions from starts wait for the admin or count at once (spec/06). */
      v.object({ name: v.literal("positionsApproveMode"), value: approveMode }),
      /** Whether cards show Sportmonks' photos, or every one his club's shirt (S12.46). */
      v.object({ name: v.literal("showPlayerPhotos"), value: v.boolean() }),
    ),
  ).index("by_name", ["name"]),
};
