import { defineTable } from "convex/server";
import { v } from "convex/values";

// Sign-in (#20, spec/02). Emails are stored trimmed and lower-cased (`normaliseEmail`).

/** An email the admin let sign in (spec/13, Joining). The admin's own email needs no row. */
const allowedEmailFields = { email: v.string() };

/** One ask for a link that was answered "check your email", on the list or not, so the hourly
 *  limit counts every email alike. A refused ask (too many, or paused) is told so and not stored;
 *  one for something that can't be an address is answered the same, but not stored either. Kept
 *  for `SIGN_IN_ASKS_KEPT_MS` (signInLinks.ts). */
const signInAskFields = {
  email: v.string(),
  askedAt: v.number(),
  /** Whether the email was on the list, so a link was to be sent. */
  listed: v.boolean(),
  /** When Convex Auth's send took this ask; a send with no ask to take is refused. */
  claimedAt: v.optional(v.number()),
  /** Why the email wasn't sent, when it wasn't. */
  sendError: v.optional(v.string()),
};

/** The emails a person can switch off on the Account page, in its order (spec/25 S25.4): "on the
 *  clock" (draft/draftLetters.ts's `tellUpNext`) and waiver results. */
export const SWITCHABLE_EMAILS = ["onTheClock", "waiverResults"] as const;
export const switchableEmail = v.union(v.literal("onTheClock"), v.literal("waiverResults"));

export const signInTables = {
  allowedEmails: defineTable(allowedEmailFields).index("by_email", ["email"]),
  signInAsks: defineTable(signInAskFields)
    .index("by_email_and_askedAt", ["email", "askedAt"])
    .index("by_askedAt", ["askedAt"]),
  /** Each person's own time zone, as their browser last named it, so what they read tells time
   *  in it (#442). One row per email. */
  timeZones: defineTable({ email: v.string(), zone: v.string() }).index("by_email", ["email"]),
  /** Each person's one display name across their leagues (spec/25 S25.2), once it differs from the
   *  part of their email before the @, which it starts as (S16.11). One row per email. */
  displayNames: defineTable({ email: v.string(), name: v.string() }).index("by_email", ["email"]),
  /** Each email a person switched off on the Account page (spec/25 S25.4); with no row it is on. */
  emailsOff: defineTable({ email: v.string(), kind: switchableEmail }).index("by_email_and_kind", ["email", "kind"]),
};
