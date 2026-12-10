import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "../_generated/server";
import { emailsNow, FAILURE_EMAIL_GAP_MS } from "./feedFailureEmails";
import { sendEmail } from "../outbound/email";
import { takeTodaysEmail } from "../outbound/emailLimit";
import { leagueLabel } from "../shared/errors";
import { LEAGUE_JOB_FAILED, leagueJobValidator, type LeagueJob } from "../shared/feedSchedule";
import { capitalised, momentIn } from "../shared/moments";
import { PRODUCT_NAME } from "../shared/product";
import { daysWords } from "../shared/time";
import { adminEmail } from "../signIn/allowedEmails";

// The email the admin gets when a league job fails (#2874, S15.15): a waiver run, a trade's close,
// the live tick's scoring or a gameweek's, the jobs that change a real league's saved data or
// points. "At most once a day per job, as feeds do": the first failure emails at once, and repeats
// that day go only to the run logs, each job in each league its own slot. It takes the feed email's
// once-a-day gap and the day's emails (feedFailureEmails.ts, emailLimit.ts): with none left it isn't
// sent, and one the service refuses is forgotten, so the next failure tries again.

/** What failed, when, and why; `note`, a line the job adds after the failure. */
export type LeagueJobFailure = { at: number; failure: string; note?: string };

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

/** Emails the admin that `job` failed in `league`, at most once a day for each job in each league. */
export async function emailLeagueJobFailed(ctx: MutationCtx, job: LeagueJob, league: Doc<"leagues">, failed: LeagueJobFailure): Promise<void> {
  const emailed = await ctx.db
    .query("leagueJobFailureEmails")
    .withIndex("by_leagueId_and_job", (q) => q.eq("leagueId", league._id).eq("job", job))
    .unique();
  if (!emailsNow(emailed?.emailedAt ?? null, failed.at)) return;
  if (!(await takeTodaysEmail(ctx))) {
    console.error(`${leagueLabel(league)}: ${LEAGUE_JOB_FAILED[job]}, but the day's emails are all gone, so the admin wasn't emailed: ${failed.failure}`);
    return;
  }
  const row = emailed === null ? await ctx.db.insert("leagueJobFailureEmails", { leagueId: league._id, job, emailedAt: failed.at }) : emailed._id;
  if (emailed !== null) await ctx.db.patch("leagueJobFailureEmails", row, { emailedAt: failed.at });
  await ctx.scheduler.runAfter(0, internal.admin.leagueJobEmails.send, { row, job, leagueName: league.name, ...failed });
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
