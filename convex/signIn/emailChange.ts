import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalMutation } from "../_generated/server";
import { anEmailLeftToday, countTodaysEmail } from "../outbound/emailLimit";
import { sendEmail, siteUrl } from "../outbound/email";
import { logFailure } from "../shared/errors";
import { callerEmail, namedEmail, refuse } from "../shared/leagueAccess";
import { HOUR_MS } from "../shared/time";
import { emailChangeEmail, emailChangeRefusals } from "./emailChangeWords";
import { ASKS_PER_HOUR } from "./signInLinks";
import { LINK_LIFETIME_MS } from "./signInLimits";

// Asking to change your email from the Account page (spec/25 S25.5, S25.6; #3371, part of #3039):
// a link goes to the new address, and nothing changes until it is opened (#3372 opens it, through
// emailMove.ts). An address that already has an account is refused when typed, with no link sent;
// only the newest link works; otherwise each link keeps the sign-in link's rules (S02.2, S02.5):
// it lasts an hour, at most ASKS_PER_HOUR are asked for an hour, and none past the day's email
// limit (Craig, 10 Dec 2026, on #3039).

/** Where the link opens: the Account page, holding the ask's token. */
export const EMAIL_CHANGE_PARAM = "emailChange";
const linkTo = (token: string) => `${siteUrl()}/account?${EMAIL_CHANGE_PARAM}=${token}`;

const recorded = v.union(v.object({ to: v.string(), token: v.string() }), v.object({ refused: v.string() }));

/** The signed-in person asks to move to `email`: refused with the reason, or the link is sent. */
export const ask = action({
  args: { email: v.string() },
  returns: v.null(),
  handler: async (ctx, { email }) => {
    // Typed here: the module's own functions' types can't be read back while they are inferred.
    const asked: Infer<typeof recorded> = await ctx.runMutation(internal.signIn.emailChange.recordAsk, { email });
    if ("refused" in asked) refuse(asked.refused);
    try {
      await sendEmail(asked.to, emailChangeEmail(linkTo(asked.token), Date.now()));
    } catch (error) {
      logFailure(`The link to change an email to ${asked.to} wasn't sent`, error);
      refuse(emailChangeRefusals.notSent);
    }
    return null;
  },
});

/** Checks the ask, then keeps it and counts its email, taking the token off any earlier ask. A
 *  refusal comes back rather than thrown, so the action says it as is. */
export const recordAsk = internalMutation({
  args: { email: v.string() },
  returns: recorded,
  handler: async (ctx, args) => {
    const from = await callerEmail(ctx);
    const to = namedEmail(args.email);
    if (to === from) return { refused: emailChangeRefusals.yours };
    const taken = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", to))
      .first();
    if (taken !== null) return { refused: emailChangeRefusals.taken };
    const now = Date.now();
    // Every ask still kept is within the hour: each is deleted when its link ends (`forget`).
    const lastHour = await ctx.db
      .query("emailChanges")
      .withIndex("by_from_and_askedAt", (q) => q.eq("from", from).gt("askedAt", now - HOUR_MS))
      .take(ASKS_PER_HOUR);
    if (lastHour.length >= ASKS_PER_HOUR) return { refused: emailChangeRefusals.tooMany };
    if (!(await anEmailLeftToday(ctx, "signInLink"))) return { refused: emailChangeRefusals.paused };

    for (const earlier of lastHour) if (earlier.token !== undefined) await ctx.db.patch("emailChanges", earlier._id, { token: undefined });
    const token = crypto.randomUUID();
    const expiresAt = now + LINK_LIFETIME_MS;
    const askId = await ctx.db.insert("emailChanges", { from, to, askedAt: now, token, expiresAt });
    await ctx.scheduler.runAt(expiresAt, internal.signIn.emailChange.forget, { askId });
    // Counted before it is sent, as every email is (emailLimit.ts).
    await countTodaysEmail(ctx);
    return { to, token };
  },
});

/** Deletes an ask once its link has ended. */
export const forget = internalMutation({
  args: { askId: v.id("emailChanges") },
  returns: v.null(),
  handler: async (ctx, { askId }) => {
    if ((await ctx.db.get("emailChanges", askId)) !== null) await ctx.db.delete("emailChanges", askId);
    return null;
  },
});
