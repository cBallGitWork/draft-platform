import { defineTable } from "convex/server";
import { v } from "convex/values";
import { approveMode } from "./positions";
import { FEEDS, lateAfterSetting } from "../shared/feedSchedule";

// The platform's own settings, the admin's to change (spec/15; admin/platformSettings.ts): every
// platform-wide setting lives here, one row per setting (#200), so none gets a table of its own. A
// league's rules are never here. Positions from starts' settings (spec/06) moved here from their
// own one-row table, positionSettings, which goes once positions/positionSettingsMove.ts has run.

/** A setting on the admin's dashboard form (spec/15). */
export const platformSettingName = v.union(
  v.literal("statCorrectionWindowMinutes"),
  v.literal("scoutsPerTeam"),
  v.literal("matchdayHoursBefore"),
  v.literal("matchdayHoursAfter"),
  /** Each feed's expected gap in minutes, past which it is late (S15.10). */
  ...FEEDS.map((feed) => v.literal(lateAfterSetting(feed))),
);

/** How many starts in a row elsewhere flag a position from starts, and remove it (spec/06). */
const positionsThresholdName = v.union(v.literal("positionsFlagAfter"), v.literal("positionsRemoveAfter"));

/** The key players (`playerKey`), clubs (`clubKey`) or matches (`matchKey`) are on: FPL's code until
 *  their switch (#3018 for players, #3019 for clubs, #3020 for matches) sets Sportmonks' id (S20.34;
 *  Craig, 12 Nov 2026, on #1423). Absent is FPL's code. */
export const feedKey = v.union(v.literal("fplCode"), v.literal("sportmonksId"));

export const platformTables = {
  platformSettings: defineTable(
    v.union(
      v.object({ name: v.union(platformSettingName, positionsThresholdName), value: v.number() }),
      /** Whether positions from starts wait for the admin or count at once (spec/06). */
      v.object({ name: v.literal("positionsApproveMode"), value: approveMode }),
      v.object({ name: v.literal("playerKey"), value: feedKey }),
      v.object({ name: v.literal("clubKey"), value: feedKey }),
      v.object({ name: v.literal("matchKey"), value: feedKey }),
      /** Whether cards show Sportmonks' photos, or every one his club's shirt (S12.46). */
      v.object({ name: v.literal("showPlayerPhotos"), value: v.boolean() }),
    ),
  ).index("by_name", ["name"]),
};
