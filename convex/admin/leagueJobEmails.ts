import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { FAILURE_EMAIL_GAP_MS } from "./feedFailureEmails";
import { sendEmail } from "../outbound/email";
import { LEAGUE_JOB_FAILED, leagueJobValidator, type LeagueJob } from "../football/feed/feedSchedule";
import type { LeagueJobFailure } from "../shared/leagueJobFailures";
import { capitalised, momentIn } from "../shared/moments";
import { PRODUCT_NAME } from "../shared/product";
import { daysWords } from "../shared/time";
import { adminEmail } from "../signIn/allowedEmails";

// The email the admin gets when a league job fails (#2874, S15.15), once its once-a-day slot and
// the day's emails allow (shared/leagueJobFailures.ts). One the service refuses is forgotten, so
// the job's next failure in the league tries again, as a feed's does (feedFailureEmails.ts).

/** Wording for Craig to change in the pull request. */
export function leagueJobEmail(job: LeagueJob, leagueName: string, { at, failure, note }: LeagueJobFailure, zone: string | undefined) {
  return {
    subject: `${PRODUCT_NAME}: ${LEAGUE_JOB_FAILED[job]} in ${leagueName}`,
    text: [
      `${capitalised(LEAGUE_JOB_FAILED[job])} in ${leagueName} on ${momentIn(at, zone)}:`,
      "",
      failure,
      "",
      ...(note === undefined ? [] : [note, ""]),
      `It won't email you about this in ${leagueName} again for ${daysWords(FAILURE_EMAIL_GAP_MS)}.`,
    ].join("\n"),
  };
}

export const send = internalAction({
  args: {
    row: v.id("leagueJobFailureEmails"),
    job: leagueJobValidator,
    leagueName: v.string(),
    at: v.number(),
    failure: v.string(),
    note: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { row, job, leagueName, ...failed }) => {
    try {
      const admin = adminEmail();
      const zone = (await ctx.runQuery(internal.signIn.timeZone.zoneFor, { email: admin })) ?? undefined;
      await sendEmail(admin, leagueJobEmail(job, leagueName, failed, zone));
    } catch (sendError) {
      console.error(`The email saying ${LEAGUE_JOB_FAILED[job]} in ${leagueName} wasn't sent to the admin:`, sendError);
      await ctx.runMutation(internal.admin.leagueJobEmails.forgetUnsent, { row, emailedAt: failed.at });
    }
    return null;
  },
});

/** Forgets an email that wasn't sent, so the job's next failure in the league emails again: only
 *  while the row still records that email, never a later one. */
export const forgetUnsent = internalMutation({
  args: { row: v.id("leagueJobFailureEmails"), emailedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { row, emailedAt }) => {
    const emailed = await ctx.db.get("leagueJobFailureEmails", row);
    if (emailed?.emailedAt === emailedAt) await ctx.db.delete("leagueJobFailureEmails", row);
    return null;
  },
});
