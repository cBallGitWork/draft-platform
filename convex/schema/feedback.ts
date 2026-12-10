import { defineTable } from "convex/server";
import { v } from "convex/values";

// Feedback to the admin (#357, spec/15): one row a message, kept for him to read on his dashboard
// until he deletes it (#395), and copied by the lead to a GitHub issue (#2880).
export const feedbackTables = {
  feedback: defineTable({
    /** Who sent it, by email. */
    from: v.string(),
    at: v.number(),
    message: v.string(),
    /** The address of the page the sender opened Feedback from (#2880); absent on rows kept before
     *  it, and on one sent from a tab older than it. */
    page: v.optional(v.string()),
    /** When the admin marked it read (#395); absent while unread. */
    readAt: v.optional(v.number()),
    /** When the lead copied it to a GitHub issue (#2880); absent until then. */
    copiedAt: v.optional(v.number()),
  })
    .index("by_at", ["at"])
    // How many one person sent in the last day, for the daily limit (#395).
    .index("by_from_and_at", ["from", "at"])
    // What the lead hasn't copied to GitHub yet, oldest first (#2880).
    .index("by_copiedAt_and_at", ["copiedAt", "at"]),
};
