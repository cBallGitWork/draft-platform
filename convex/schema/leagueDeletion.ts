import { v } from "convex/values";

// Deleting a league (#75): how it works is in leagueDeletion.ts.

/** Why one person wasn't emailed that their league has been deleted: the email service didn't
 *  send it, or, only in rows kept before #837, the day's emails had all gone (they wait for the
 *  next day now, deletionNotices.ts). */
export const unemailedReason = v.union(v.literal("paused"), v.literal("notSent"));

export const leagueDeletion = v.object({
  /** Who deleted it, by email: the admin or its commissioner, who both see it and can undo it. */
  by: v.string(),
  deletesAt: v.number(),
  /** The scheduled deleteForGood, which undoing cancels. */
  scheduledId: v.id("_scheduled_functions"),
});

/** One person who wasn't emailed that a league has been deleted (#320). The league is gone by
 *  then, so the row stands alone: it names the league rather than pointing at it. No screen reads
 *  it, as the log says the same, and it goes after UNEMAILED_KEPT_MS (deletionNotices.ts, #897). */
export const unemailedDeletionFields = {
  leagueName: v.string(),
  /** Who deleted it, by email. */
  by: v.string(),
  email: v.string(),
  reason: unemailedReason,
  /** What the email service said when it refused it (#215), as signInAsks keeps; absent in rows
   *  kept before then. */
  sendError: v.optional(v.string()),
  at: v.number(),
};
