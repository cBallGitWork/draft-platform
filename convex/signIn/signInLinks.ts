import { v, type Infer } from "convex/values";
import { api, internal } from "../_generated/api";
import { action, internalMutation, type ActionCtx, type MutationCtx, type QueryCtx } from "../_generated/server";
import { EMAIL_PROVIDER } from "./adminLink";
import { isAllowed, userByEmail } from "./allowedEmails";
import { isEmailAddress, normaliseEmail } from "./emailAddress";
import { appPathOrNone } from "./nextPath";
import { signInReply, type SignInReply } from "./signInReplies";
import { anEmailLeftToday, countTodaysEmail, type EmailKind } from "../outbound/emailLimit";
import { logFailure } from "../shared/errors";
import { BATCH_SIZE } from "../shared/syncRuns";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../shared/time";

// Asking for a sign-in link (spec/02, #20). The sign-in page asks through `ask`, which applies the
// hourly limit, the day's email limit and the allowed list before Convex Auth makes a link, so a
// refused ask never replaces the link an earlier email carries. Convex Auth's `auth:signIn` is
// public too, so the mutation that makes a link first claims the ask that let this email through
// a moment ago (`claimAsk`, from convex/auth.ts): called directly, it is refused with nothing
// written, so no earlier link is replaced and no account is made.

/** Whether this email has ever opened a sign-in link. Convex Auth makes the user even when the link
 *  fails, and marks it verified only once a link of theirs is opened. */
export async function hasOpenedALink(ctx: QueryCtx, email: string): Promise<boolean> {
  const user = await userByEmail(ctx, email);
  return user?.emailVerificationTime !== undefined;
}

/** spec/02: one email asks for at most this many links an hour. */
export const ASKS_PER_HOUR = 3;
/** How long after `ask` lets an email through its link may take that ask. */
const CLAIM_WINDOW_MS = MINUTE_MS;
/** How long an ask is kept: past the hour the limit reads, so a `sendError` stays readable. */
export const SIGN_IN_ASKS_KEPT_MS = WEEK_MS;

const emailKind = v.union(v.literal("signInLink"), v.literal("otherMail"));

const askOutcome = v.union(
  v.object({ outcome: v.literal("send"), askId: v.id("signInAsks") }),
  v.object({ outcome: v.union(v.literal("unlisted"), v.literal("tryLater"), v.literal("paused")) }),
);

/** Open to anyone, signed in or not: ASKS_PER_HOUR asks an email an hour, none past the day's email
 *  limit, and a link goes only to an allowed email. A link that wasn't sent is still told "check
 *  your email", as an unlisted email is, so the reply never shows who is on the list (spec/02,
 *  #2065); the failure is logged and kept on the ask. */
export const ask = action({
  args: { email: v.string(), next: v.optional(v.string()) },
  returns: signInReply,
  handler: async (ctx, { email, next }): Promise<SignInReply> => {
    // `next`, the address asked for before signing in, is where the link leads back to (UI-063).
    const reply = await askForLink(ctx, email, appPathOrNone(next));
    return reply === "notSent" ? "checkYourEmail" : reply;
  },
});

/** `ask`'s work, for the server's own sends too: a newly named commissioner's link (leagues.ts),
 *  and joining's (#73), whose links lead back to `redirectTo`, a path in the app. An emailed
 *  invite, which waits for tomorrow by itself, is `otherMail`: it never takes the emails kept for
 *  sign-in links (S02.5). */
export async function askForLink(ctx: ActionCtx, typedEmail: string, redirectTo?: string, kind: EmailKind = "signInLink"): Promise<SignInReply> {
  const email = normaliseEmail(typedEmail);
  const asked: Infer<typeof askOutcome> = await ctx.runMutation(internal.signIn.signInLinks.recordAsk, { email, kind });
  switch (asked.outcome) {
    case "tryLater":
    case "paused":
      return asked.outcome;
    case "unlisted":
      return "checkYourEmail";
    case "send":
      try {
        // Convex Auth's own action makes the link and sends it: only it holds its config.
        await ctx.runAction(api.auth.signIn, { provider: EMAIL_PROVIDER, params: { email, redirectTo } });
        return "checkYourEmail";
      } catch (error) {
        const sendError = logFailure(`The sign-in link to ${email} wasn't sent`, error);
        await ctx.runMutation(internal.signIn.signInLinks.recordSendError, { askId: asked.askId, sendError });
        return "notSent";
      }
  }
}

export const recordAsk = internalMutation({
  args: { email: v.string(), kind: v.optional(emailKind) },
  returns: askOutcome,
  handler: async (ctx, { email, kind = "signInLink" }) => {
    const now = Date.now();
    const lastHour = await ctx.db
      .query("signInAsks")
      .withIndex("by_email_and_askedAt", (q) => q.eq("email", email).gt("askedAt", now - HOUR_MS))
      .take(ASKS_PER_HOUR);
    if (lastHour.length >= ASKS_PER_HOUR) return { outcome: "tryLater" as const };

    // Before the list is read, so a paused day reads the same for every email.
    if (!(await anEmailLeftToday(ctx, kind))) return { outcome: "paused" as const };

    // Told the same as an unlisted email, but not stored: anyone can call `ask` with any string.
    if (!isEmailAddress(email)) return { outcome: "unlisted" as const };

    const listed = await isAllowed(ctx, email);
    const askId = await ctx.db.insert("signInAsks", { email, askedAt: now, listed });
    if (!listed) return { outcome: "unlisted" as const };

    // Counted before it is sent, as every email is (emailLimit.ts).
    await countTodaysEmail(ctx);
    return { outcome: "send" as const, askId };
  },
});

/** Claims the oldest ask that let this email through in the last minute and that no link has
 *  claimed yet, so two asks at once each get theirs; throws with none. The email must match as
 *  `ask` stored it, trimmed and lower-cased. */
export async function claimAsk(ctx: MutationCtx, email: string): Promise<void> {
  const now = Date.now();
  const lastMinute = await ctx.db
    .query("signInAsks")
    .withIndex("by_email_and_askedAt", (q) => q.eq("email", email).gt("askedAt", now - CLAIM_WINDOW_MS))
    .take(ASKS_PER_HOUR);
  const unclaimed = lastMinute.find((asked) => asked.listed && asked.claimedAt === undefined);
  if (!unclaimed) throw new Error(`No ask let ${email} through: a sign-in link is sent only by signIn/signInLinks:ask`);
  await ctx.db.patch("signInAsks", unclaimed._id, { claimedAt: now });
}

export const recordSendError = internalMutation({
  args: { askId: v.id("signInAsks"), sendError: v.string() },
  returns: v.null(),
  handler: async (ctx, { askId, sendError }) => {
    await ctx.db.patch("signInAsks", askId, { sendError });
    return null;
  },
});

/** Deletes the asks older than `SIGN_IN_ASKS_KEPT_MS`, a batch a run, handing on to the next while
 *  any are left. The daily run-log prune starts it once it has finished (admin/runLogs.ts). */
export const pruneSignInAsks = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const expired = await ctx.db
      .query("signInAsks")
      .withIndex("by_askedAt", (q) => q.lt("askedAt", Date.now() - SIGN_IN_ASKS_KEPT_MS))
      .take(BATCH_SIZE);
    for (const asked of expired) await ctx.db.delete("signInAsks", asked._id);
    console.log(`Pruned ${expired.length} signInAsks rows`);
    if (expired.length === BATCH_SIZE) await ctx.scheduler.runAfter(0, internal.signIn.signInLinks.pruneSignInAsks, {});
    return null;
  },
});
