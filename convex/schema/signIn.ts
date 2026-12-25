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

/** One ask to move a person from `from` to `to` (spec/25 S25.6), whose link went to `to`. Asking
 *  again takes `token` off the earlier asks, so only the newest link works (Craig, 10 Dec 2026, on
 *  #3039). Each is deleted once its link ends, an hour on, which is all the hourly limit reads
 *  (emailChange.ts). */
const emailChangeFields = {
  from: v.string(),
  to: v.string(),
  askedAt: v.number(),
  /** The link's token while the link works; gone once a newer ask cancels it. */
  token: v.optional(v.string()),
  /** When the link stops working: an hour after it was asked for, as a sign-in link (S02.2). */
  expiresAt: v.number(),
};

/** One sign-in as a seeded bot, on staging alone (spec/20 S20.28; signIn/testManager.ts): deleted as
 *  it is used, or once it ends. */
const testSignInFields = { userId: v.id("users"), token: v.string(), expiresAt: v.number() };

/** The emails a person can switch off on the Account page (spec/25 S25.4): "on the clock"
 *  (draft/draftLetters.ts's `tellUpNext`) and waiver results. */
export const SWITCHABLE_EMAILS = ["onTheClock", "waiverResults"] as const;
export const switchableEmail = v.union(...SWITCHABLE_EMAILS.map((kind) => v.literal(kind)));

export const signInTables = {
  allowedEmails: defineTable(allowedEmailFields).index("by_email", ["email"]),
  signInAsks: defineTable(signInAskFields)
    .index("by_email_and_askedAt", ["email", "askedAt"])
    .index("by_askedAt", ["askedAt"]),
  emailChanges: defineTable(emailChangeFields).index("by_from_and_askedAt", ["from", "askedAt"]).index("by_token", ["token"]),
  /** Each person's own time zone, as their browser last named it, so what they read tells time
   *  in it (#442). One row per email. */
  timeZones: defineTable({ email: v.string(), zone: v.string() }).index("by_email", ["email"]),
  /** Each person's one display name across their leagues (spec/25 S25.2), stored when they join
   *  one (S25.15). Anyone who joined before that has no row until they change it, and is read as the
   *  part of their email before the @ (S16.11). One row per email. */
  displayNames: defineTable({ email: v.string(), name: v.string() }).index("by_email", ["email"]),
  /** Each email a person switched off on the Account page (spec/25 S25.4); with no row it is on. */
  emailsOff: defineTable({ email: v.string(), kind: switchableEmail }).index("by_email_and_kind", ["email", "kind"]),
  testSignIns: defineTable(testSignInFields).index("by_token", ["token"]),
};
