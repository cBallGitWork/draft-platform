import { type Infer, v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { bylineNow } from "../shared/displayNames";
import { sendEmail } from "../outbound/email";
import { addressNow, heldEmail, type HeldEmail, holdEmail, takeTodaysEmail as takeOne, waitForTomorrow } from "../outbound/emailLimit";
import { errorMessage } from "../shared/errors";
import { BATCH_SIZE } from "../shared/syncRuns";
import { DAY_MS } from "../shared/time";

// The email each person with a part in a league gets once leagueDeletion.deleteForGood has removed
// it (#320, spec/13, Deleting): "just delay the deletion email until its actually gone". Each
// counts against the day's emails as a sign-in link does (emailLimit.ts). Those past the day's
// limit wait for the next day, as invites do (spec/13, #837): `send` runs again then with the
// emails left, a job carrying its own arguments, so nothing waiting is saved anywhere else. One the
// email service refuses is logged and kept in unemailedDeletions with what the service said, as
// there is no league left to keep it on. No screen shows those rows, as the log says the same to the
// admin, and each goes after UNEMAILED_KEPT_MS, so no one's address is held for good (Claude's call
// on #897, Craig's "your call").

/** Wording for Craig to change in the pull request: `byline` names whoever deleted it as Mail does,
 *  never by email (S16.11). */
function deletionEmail(leagueName: string, byline: string) {
  return {
    subject: `${leagueName} has been deleted`,
    text: `${byline} deleted ${leagueName}. It is gone for good, with its teams, Mail and history.`,
  };
}

/** What the log says when one person wasn't emailed, before why. */
export const notEmailedLog = (to: string) => `The email saying a league has been deleted wasn't sent to ${to}:`;
/** What the log says when the day's limit leaves `count` of them for the next day. */
export const waitingLog = (count: number) =>
  `${count} of the emails saying a league has been deleted wait for tomorrow: today's have all been sent`;

/** Whom one goes to: an address on the first run, held with its account's id once it waits
 *  (`holdEmail`, #4148). */
const noticeTo = v.union(v.string(), heldEmail);
const heldOf = (email: Infer<typeof noticeTo>): HeldEmail => (typeof email === "string" ? { to: email } : email);

// Its path is saved with each run waiting for tomorrow: renaming it is its own PR (docs/REFACTORING.md).
export const send = internalAction({
  args: { leagueName: v.string(), by: v.string(), emails: v.array(noticeTo) },
  returns: v.null(),
  handler: async (ctx, { leagueName, by, emails }) => {
    const email = deletionEmail(leagueName, await ctx.runQuery(internal.leagues.deletionNotices.bylineOf, { email: by }));
    for (const [index, held] of emails.entries()) {
      // One held for tomorrow goes where the account is now: none once it's deleted (#4148).
      const to = await ctx.runQuery(internal.leagues.deletionNotices.addressOf, { email: held });
      if (to === null) continue;
      if (!(await ctx.runMutation(internal.leagues.deletionNotices.takeTodaysEmail, {}))) {
        await ctx.runMutation(internal.leagues.deletionNotices.holdForTomorrow, { leagueName, by, emails: emails.slice(index) });
        return null;
      }
      const sendError = await sendOne(to, email);
      if (sendError !== null) await ctx.runMutation(internal.leagues.deletionNotices.recordUnemailed, { leagueName, by, email: to, sendError });
    }
    return null;
  },
});

/** Where one goes now, or null once its account is deleted: an action's way to `addressNow`. */
export const addressOf = internalQuery({
  args: { email: noticeTo },
  returns: v.union(v.string(), v.null()),
  handler: (ctx, { email }) => addressNow(ctx, heldOf(email)),
});

/** Holds those not yet emailed for tomorrow, each with its account's id (`holdEmail`). */
export const holdForTomorrow = internalMutation({
  args: { leagueName: v.string(), by: v.string(), emails: v.array(noticeTo) },
  returns: v.null(),
  handler: async (ctx, { leagueName, by, emails }) => {
    const waiting = await Promise.all(emails.map((email) => holdEmail(ctx, heldOf(email))));
    console.log(waitingLog(waiting.length));
    await waitForTomorrow(ctx.scheduler, internal.leagues.deletionNotices.send, { leagueName, by, emails: waiting });
    return null;
  },
});

/** How the email names `email`, who deleted the league: an action's way to `bylineNow`. */
export const bylineOf = internalQuery({
  args: { email: v.string() },
  returns: v.string(),
  handler: (ctx, { email }) => bylineNow(ctx, email),
});

/** Sends one email, already counted: null once the email service took it, or, with the refusal
 *  logged, what it said. */
async function sendOne(to: string, email: ReturnType<typeof deletionEmail>): Promise<string | null> {
  try {
    await sendEmail(to, email);
    return null;
  } catch (error) {
    console.error(notEmailedLog(to), error);
    return errorMessage(error);
  }
}

/** Counts one of today's emails, or says none is left (emailLimit.ts): an action's way in. */
export const takeTodaysEmail = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: (ctx) => takeOne(ctx),
});

/** Keeps one the email service refused, with what it said. Rows with reason "paused" were kept
 *  before #837, when the day's limit dropped an email rather than waiting: none is written now. */
export const recordUnemailed = internalMutation({
  args: { leagueName: v.string(), by: v.string(), email: v.string(), sendError: v.string() },
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("unemailedDeletions", { ...row, reason: "notSent", at: Date.now() });
    return null;
  },
});

/** How long a row of unemailedDeletions is kept: 30 days, as long as a run log that succeeded was
 *  before #2002 cut those to 7 for the Convex quota, which these few rows don't touch. */
export const UNEMAILED_KEPT_MS = 30 * DAY_MS;

/** Deletes the rows older than `UNEMAILED_KEPT_MS`, a batch a run, handing on to the next while any
 *  are left. The daily run-log prune starts it once it has finished (admin/runLogs.ts). */
export const pruneUnemailed = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const expired = await ctx.db
      .query("unemailedDeletions")
      .withIndex("by_at", (q) => q.lt("at", Date.now() - UNEMAILED_KEPT_MS))
      .take(BATCH_SIZE);
    for (const row of expired) await ctx.db.delete("unemailedDeletions", row._id);
    console.log(`Pruned ${expired.length} unemailedDeletions rows`);
    if (expired.length === BATCH_SIZE) await ctx.scheduler.runAfter(0, internal.leagues.deletionNotices.pruneUnemailed, {});
    return null;
  },
});
