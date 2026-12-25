import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { emailsNow } from "../admin/feedFailureEmails";
import { takeTodaysEmail } from "../outbound/emailLimit";
import { leagueLabel, logFailure } from "./errors";
import { LEAGUE_JOB_FAILED, type LeagueJob } from "../football/feed/feedSchedule";

// A league job that fails emails the admin (#2874, S15.15): a waiver run, a trade's close, the live
// tick's scoring or a gameweek's, the jobs that change a real league's saved data or points. "At
// most once a day per job, as feeds do": the first failure emails at once, and repeats that day go
// only to the run logs, each job in each league its own slot. It takes the feed email's once-a-day
// gap and the day's emails (admin/feedFailureEmails.ts, outbound/emailLimit.ts): with none left it
// isn't sent. The email itself, and what happens when the service refuses it: admin/leagueJobEmails.ts.

/** What failed, when, and why; `note`, a line the job adds after the failure. */
export type LeagueJobFailure = { at: number; failure: string; note?: string };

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

/** Emails the admin what failed in one run of `job`, a line each (`eachTeam`), as
 *  `emailLeagueJobFailed` does; nothing when `failures` is empty. */
export async function emailFailures(ctx: MutationCtx, job: LeagueJob, league: Doc<"leagues">, failures: readonly string[], at = Date.now()): Promise<void> {
  if (failures.length > 0) await emailLeagueJobFailed(ctx, job, league, { at, failure: failures.join("\n") });
}

/** Runs `step` for each of `teams` in turn, so one that throws is logged, as `logWords` puts it, and
 *  never stops the others. Returns a line for each that failed, for the admin's email (`emailFailures`). */
export async function eachTeam(
  gameweek: number,
  teams: readonly Doc<"teams">[],
  logWords: (team: Doc<"teams">) => string,
  step: (team: Doc<"teams">) => Promise<void>,
): Promise<string[]> {
  const failures: string[] = [];
  for (const team of teams) {
    try {
      await step(team);
    } catch (error: unknown) {
      failures.push(`Gameweek ${gameweek}, ${team.name}: ${logFailure(logWords(team), error)}`);
    }
  }
  return failures;
}
