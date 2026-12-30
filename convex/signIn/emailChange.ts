import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, mutation, type QueryCtx } from "../_generated/server";
import { anEmailLeftToday, countTodaysEmail, waitForTomorrow } from "../outbound/emailLimit";
import { sendEmail, siteUrl } from "../outbound/email";
import { LEAGUES_READ_MOST, takeAllOrThrow } from "../shared/cappedRead";
import { logFailure } from "../shared/errors";
import { callerEmail, namedEmail, refuse } from "../shared/leagueAccess";
import { HOUR_MS } from "../shared/time";
import { userByEmail } from "./allowedEmails";
import { emailChangedNote, emailChangeEmail, emailChangeRefusals } from "./emailChangeWords";
import { moveEmail } from "./emailMove";
import { EMAIL_CHANGE_PARAM } from "./nextPath";
import { ASKS_PER_HOUR } from "./signInLinks";
import { LINK_LIFETIME_MS } from "./signInLimits";

// Changing your email from the Account page (spec/25 S25.5-S25.7; #3371 and #3372, part of #3039):
// a link goes to the new address, and nothing changes until it is opened; opening it moves him
// there (emailMove.ts) and the old address gets a note. An address that already has an account is
// refused when typed, with no link sent; only the newest link works; otherwise each link keeps the
// sign-in link's rules (S02.2, S02.5): it lasts an hour, at most ASKS_PER_HOUR are asked for an
// hour, and none past the day's email limit (Craig, 10 Dec 2026, on #3039). An address running a
// team in a league he runs one in is refused too, typed or opened: one manager runs one team
// (spec/15, Joining a league; #4796).

/** Where the link opens: the Account page, holding the ask's token. */
const linkTo = (token: string) => `${siteUrl()}/account?${EMAIL_CHANGE_PARAM}=${token}`;

const recorded = v.union(v.object({ to: v.string(), token: v.string() }), v.object({ refused: v.string() }));

/** The leagues `email` runs a team in: one team a league at most (putOnTeam, teams.ts). */
async function leaguesManagedBy(ctx: QueryCtx, email: string) {
  const teams = await takeAllOrThrow(
    ctx.db.query("teams").withIndex("by_managerEmail", (q) => q.eq("managerEmail", email)),
    LEAGUES_READ_MOST,
    `${email} runs more than ${LEAGUES_READ_MOST} teams`,
  );
  return teams.map((team) => team.leagueId);
}

/** Why `from` can't move to `to`, or null: an account already there, or a team in his league. */
async function moveRefusal(ctx: QueryCtx, from: string, to: string): Promise<string | null> {
  if ((await userByEmail(ctx, to)) !== null) return emailChangeRefusals.taken;
  const his = await leaguesManagedBy(ctx, from);
  if ((await leaguesManagedBy(ctx, to)).some((leagueId) => his.includes(leagueId))) return emailChangeRefusals.runsATeam;
  return null;
}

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
    const refusal = await moveRefusal(ctx, from, to);
    if (refusal !== null) return { refused: refusal };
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

/** Opens the link: the signed-in person, whose ask it is, moves to its new address at once, and
 *  the old address is sent a note (S25.6, S25.7). A link that is used, replaced or past its hour,
 *  or someone else's, changes nothing. Resolves with the new address. */
export const confirm = mutation({
  args: { token: v.string() },
  returns: v.string(),
  handler: async (ctx, { token }) => {
    const from = await callerEmail(ctx);
    const asked = await ctx.db
      .query("emailChanges")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (asked === null || asked.expiresAt <= Date.now()) refuse(emailChangeRefusals.linkEnded);
    if (asked.from !== from) refuse(emailChangeRefusals.notYours);
    const refusal = await moveRefusal(ctx, from, asked.to);
    if (refusal !== null) refuse(refusal);
    await ctx.db.delete("emailChanges", asked._id);
    await moveEmail(ctx, from, asked.to);
    await ctx.scheduler.runAfter(0, internal.signIn.emailChange.sendNote, { to: from });
    return asked.to;
  },
});

/** Emails the old address the note that the email changed, counted against the day's emails; past
 *  the day's limit it waits for tomorrow. Its path is saved with each run waiting for tomorrow:
 *  renaming it is its own pull request (docs/REFACTORING.md). */
export const sendNote = internalAction({
  args: { to: v.string() },
  returns: v.null(),
  handler: async (ctx, { to }): Promise<null> => {
    if (!(await ctx.runMutation(internal.leagues.deletionNotices.takeTodaysEmail, {}))) {
      await waitForTomorrow(ctx.scheduler, internal.signIn.emailChange.sendNote, { to });
      return null;
    }
    try {
      await sendEmail(to, emailChangedNote(Date.now()));
    } catch (error) {
      logFailure(`The note that an email changed wasn't sent to ${to}`, error);
    }
    return null;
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
