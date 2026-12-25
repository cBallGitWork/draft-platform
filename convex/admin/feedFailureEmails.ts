import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { failureOf, type RunOutcome } from "./feedState";
import { sendEmail } from "../outbound/email";
import { takeTodaysEmail } from "../outbound/emailLimit";
import { failureEmailKindValidator, feedNameOf, type FailureEmailKind, type Feed } from "../football/feed/feedSchedule";
import { momentIn } from "../shared/moments";
import { PRODUCT_NAME } from "../shared/product";
import { DAY_MS, MINUTE_MS, daysWords } from "../shared/time";
import { adminEmail } from "../signIn/allowedEmails";

// The email the admin gets when a feed or sync fails, "at most once a day for each feed" (#319,
// spec/15), or is late past its expected gap (S15.10). Each feed's record mutation calls
// `emailIfFailed`, so the email follows a failure however the feed was run; feeds.ts's
// `emailLateFeeds` calls `emailLate`. It counts against the day's emails (emailLimit.ts); with none left
// it isn't sent, the failure is logged, and the next failure tries again. An email the service
// refuses is logged and forgotten too, so it never quiets that feed's next failure (#1569).

/** How long after emailing that a feed failed before its next failure emails again. */
export const FAILURE_EMAIL_GAP_MS = DAY_MS;

/** Whether a feed's failure at `failedAt` emails the admin, given when it last did (null: never). */
export function emailsNow(lastEmailedAt: number | null, failedAt: number): boolean {
  return lastEmailedAt === null || failedAt - lastEmailedAt >= FAILURE_EMAIL_GAP_MS;
}

/** A Sportmonks feed's competition (#1414): its own once-a-day slot, and named in the email. */
export type FailedCompetition = { competition: number; name: string };

/** What the email is about: a run's failure, or a feed late past its expected gap (S15.10). */
const emailAbout = v.union(
  v.object({ failure: v.string() }),
  v.object({ lateAfterMs: v.number(), lastSuccessAt: v.union(v.number(), v.null()) }),
);
type EmailAbout = Infer<typeof emailAbout>;

/** What the email says of the feed: "failed" or "is late". */
const saidOf = (about: EmailAbout) => ("failure" in about ? "failed" : "is late");

/** Wording for Craig to change in the pull request. */
function failureEmail(feed: FailureEmailKind, competition: string | null, at: number, about: EmailAbout, zone: string | undefined) {
  const { name, source } = feedNameOf(feed, competition);
  const what =
    "failure" in about
      ? [`${name}, from ${source}, failed in the run on ${momentIn(at, zone)}:`, "", about.failure]
      : [
          `${name}, from ${source}, has brought no data for longer than its expected gap of ${about.lateAfterMs / MINUTE_MS} minutes, which you set on the dashboard's Site settings.`,
          about.lastSuccessAt === null ? "It hasn't arrived yet." : `It last arrived on ${momentIn(about.lastSuccessAt, zone)}.`,
        ];
  return {
    subject: `${PRODUCT_NAME}: ${name} ${saidOf(about)}`,
    text: [
      ...what,
      "",
      `The feeds page shows how it stands now. It won't email you about this feed again for ${daysWords(FAILURE_EMAIL_GAP_MS)}.`,
    ].join("\n"),
  };
}

/** Emails the admin, at most once a day for each kind, and for a Sportmonks feed each competition,
 *  if this run of `feed` failed. */
export async function emailIfFailed(
  ctx: MutationCtx,
  feed: FailureEmailKind,
  { ranAt, outcome }: { ranAt: number; outcome: RunOutcome },
  of: FailedCompetition | null = null,
) {
  const failure = failureOf(outcome);
  if (failure !== null) await emailAdmin(ctx, feed, ranAt, { failure }, of);
}

/** Emails the admin that `feed` is late at `now` (S15.10), "as a failing one does": in the same
 *  once-a-day slot as its failures, so a feed both late and failing emails once a day. */
export function emailLate(ctx: MutationCtx, feed: Feed, now: number, late: { lateAfterMs: number; lastSuccessAt: number | null }, of: FailedCompetition | null) {
  return emailAdmin(ctx, feed, now, late, of);
}

/** The row of a feed's once-a-day slot, a Sportmonks feed's by its competition. */
const emailedRow = (ctx: QueryCtx, feed: FailureEmailKind, competition: number | undefined) =>
  ctx.db
    .query("feedFailureEmails")
    .withIndex("by_feed_and_competition", (q) => q.eq("feed", feed).eq("competition", competition))
    .unique();

/** When the admin was last emailed about `feed`, for the feeds page; null for never. */
export const lastEmailedAt = async (ctx: QueryCtx, feed: Feed, competition?: number) => (await emailedRow(ctx, feed, competition))?.emailedAt ?? null;

async function emailAdmin(ctx: MutationCtx, feed: FailureEmailKind, ranAt: number, about: EmailAbout, of: FailedCompetition | null) {
  const competition = of?.competition;
  const emailed = await emailedRow(ctx, feed, competition);
  if (!emailsNow(emailed?.emailedAt ?? null, ranAt)) return;
  if (!(await takeTodaysEmail(ctx))) {
    console.error(`${feed} ${saidOf(about)}, but the day's emails are all gone, so the admin wasn't emailed${"failure" in about ? `: ${about.failure}` : "."}`);
    return;
  }
  const row =
    emailed === null ? await ctx.db.insert("feedFailureEmails", { feed, competition, emailedAt: ranAt }) : emailed._id;
  if (emailed !== null) await ctx.db.patch("feedFailureEmails", row, { emailedAt: ranAt });
  await ctx.scheduler.runAfter(0, internal.admin.feedFailureEmails.send, { row, feed, competition: of?.name, ranAt, about });
}

export const send = internalAction({
  args: {
    row: v.id("feedFailureEmails"),
    feed: failureEmailKindValidator,
    competition: v.optional(v.string()),
    ranAt: v.number(),
    about: emailAbout,
  },
  returns: v.null(),
  handler: async (ctx, { row, feed, competition, ranAt, about }) => {
    try {
      const admin = adminEmail();
      const zone = (await ctx.runQuery(internal.signIn.timeZone.zoneFor, { email: admin })) ?? undefined;
      await sendEmail(admin, failureEmail(feed, competition ?? null, ranAt, about, zone));
    } catch (sendError) {
      console.error(`The email saying ${feed} ${saidOf(about)} wasn't sent to the admin:`, sendError);
      await ctx.runMutation(internal.admin.feedFailureEmails.forgetUnsent, { row, emailedAt: ranAt });
    }
    return null;
  },
});

/** Forgets an email that wasn't sent, so the feed's next failure emails again (#1569): only while
 *  the row still records that email, never a later one. */
export const forgetUnsent = internalMutation({
  args: { row: v.id("feedFailureEmails"), emailedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { row, emailedAt }) => {
    const emailed = await ctx.db.get("feedFailureEmails", row);
    if (emailed?.emailedAt === emailedAt) await ctx.db.delete("feedFailureEmails", row);
    return null;
  },
});
