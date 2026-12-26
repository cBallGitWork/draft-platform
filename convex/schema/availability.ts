import { defineTable } from "convex/server";
import { v } from "convex/values";
import { availability, sidelineKind } from "./footballData";

// The admin's availability over the feed's (spec/06, Availability; spec/15). Kept apart from
// `players`, which the football sync rewrites every six hours, so no feed read touches his say.
// One row per player he has set, keyed on his `playerId`; clearing it deletes the row.

export const availabilityTables = {
  availabilitySettings: defineTable({
    playerId: v.number(),
    availability,
    /** What keeps him out, the admin's pick with his out alone (S06.16); none on a row saved before
     *  he could pick, which reads as injured. */
    sidelineKind: v.optional(sidelineKind),
  }).index("by_playerId", ["playerId"]),
};
