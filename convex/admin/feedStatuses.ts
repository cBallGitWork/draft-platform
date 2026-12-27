import type { Doc } from "../_generated/dataModel";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import { emailIfFailed, type FailedCompetition } from "./feedFailureEmails";
import { anyWaiting, failedMatchesOf, failureOf, GOAL_SCORE_WAIT_MS, withoutWaiting, type FeedRuns, type RunOutcome } from "./feedState";
import { FEED_RUN_TABLES, isPerCompetition, type Feed } from "../football/feed/feedSchedule";

// Each feed's status row (#2500): its last run, last success and last error, kept as each run is
// logged, so the feeds page (admin/feeds.ts) reads one row a feed, where it read up to `RUNS_READ`
// runs each, every minute. Its first run's row is worked out from the runs held, and until a
// feed's next run the page reads its runs, so nothing it shows changes.

/** How far back the page looks for a feed's last success and last error, in runs: 25 days of the
 *  football sync, or an hour and 40 minutes of live ticks. */
export const RUNS_READ = 100;

type Status = Omit<Doc<"feedStatuses">, "_id" | "_creationTime">;
type Run = { ranAt: number; outcome: RunOutcome };

/** What the feeds page shows of a feed: its runs, and its newest error. */
export type FeedStatus = FeedRuns & {
  lastError: { at: number; error: string; fixtureCodes: number[] } | null;
  /** The first run to fail after the last success, while the last run failed. */
  failingSince: number | null;
};

/** What follows a run logged in `feed`'s run table, in the same mutation: its status row kept,
 *  and the admin emailed if it failed (`of`, a Sportmonks feed's competition, for the email). */
export async function afterRunLogged(ctx: MutationCtx, feed: Feed, row: Run & { competition?: number }, of: FailedCompetition | null = null): Promise<void> {
  await keepFeedStatus(ctx, feed, row);
  await emailIfFailed(ctx, feed, (await quietFor(ctx, feed, row)) ? { ...row, outcome: withoutWaiting(row.outcome) } : row, of);
}

/** Whether a run's goals with no score yet are still too new to email about (`S15.23`): the feed
 *  has failed for less than `GOAL_SCORE_WAIT_MS`. One failing since nobody knows when isn't. */
async function quietFor(ctx: QueryCtx, feed: Feed, { ranAt, outcome, competition }: Run & { competition?: number }): Promise<boolean> {
  if (!anyWaiting(outcome)) return false;
  const failingSince = (await statusRowOf(ctx, feed, competition))?.failingSince ?? null;
  return failingSince !== null && ranAt - failingSince < GOAL_SCORE_WAIT_MS;
}

/** Keeps `feed`'s status row (for a feed run a competition at a time, `competition`'s) after a run is logged. */
export async function keepFeedStatus(ctx: MutationCtx, feed: Feed, { ranAt, outcome, competition }: Run & { competition?: number }): Promise<void> {
  // A run of such a feed naming no competition is on no row of the page.
  if (isPerCompetition(feed) && competition === undefined) return;
  const held = await statusRowOf(ctx, feed, competition);
  if (held === null) {
    await ctx.db.insert("feedStatuses", { feed, competition, ...(await statusFromRuns(runsOf(ctx, feed, competition))) });
    return;
  }
  const failure = failureOf(outcome);
  await ctx.db.replace("feedStatuses", held._id, {
    feed,
    competition,
    lastRun: lastRunOf({ ranAt, outcome }),
    lastSuccessAt: failure === null ? ranAt : held.lastSuccessAt,
    lastError: failure === null ? held.lastError : { at: ranAt, error: failure, fixtureCodes: failedMatchesOf(outcome) },
    // A row already failing before this was kept doesn't know since when, so says none until it recovers.
    failingSince: failure === null ? null : typeof held.lastRun?.failure === "string" ? (held.failingSince ?? null) : ranAt,
    runsSinceSuccess: failure === null ? 0 : held.runsSinceSuccess + 1,
    runsSinceError: failure === null ? held.runsSinceError + 1 : 0,
  });
}

/** `feed`'s status as the page shows it: a last success or error `RUNS_READ` runs old is dropped. */
export async function feedStatusOf(ctx: QueryCtx, feed: Feed, competition?: number): Promise<FeedStatus> {
  const status = (await statusRowOf(ctx, feed, competition)) ?? (await statusFromRuns(runsOf(ctx, feed, competition)));
  return {
    lastRun: status.lastRun,
    lastSuccessAt: status.runsSinceSuccess < RUNS_READ ? status.lastSuccessAt : null,
    lastError: status.lastError !== null && status.runsSinceError < RUNS_READ ? { ...status.lastError, fixtureCodes: status.lastError.fixtureCodes ?? [] } : null,
    failingSince: status.failingSince ?? null,
  };
}

/** A run as its status row's `lastRun`. */
const lastRunOf = ({ ranAt, outcome }: Run) => ({ ranAt, failure: failureOf(outcome), betweenSeasons: outcome.ok && outcome.betweenSeasons === true });

function statusRowOf(ctx: QueryCtx, feed: Feed, competition: number | undefined) {
  return ctx.db
    .query("feedStatuses")
    .withIndex("by_feed_and_competition", (q) => q.eq("feed", feed).eq("competition", competition))
    .unique();
}

/** A feed's run rows, newest first: for a feed run a competition at a time, `competition`'s alone. */
function runsOf(ctx: QueryCtx, feed: Feed, competition: number | undefined): AsyncIterable<Run> {
  if (!isPerCompetition(feed)) return ctx.db.query(FEED_RUN_TABLES[feed]).order("desc");
  if (competition === undefined) throw new Error(`the ${feed} feed's runs are read a competition at a time`);
  return ctx.db
    .query(FEED_RUN_TABLES[feed])
    .withIndex("by_competition", (q) => q.eq("competition", competition))
    .order("desc");
}

/** A status worked out from the newest `RUNS_READ` runs, its last run null with none on record. A
 *  success or error not among them counts as `RUNS_READ` runs old. */
async function statusFromRuns(runs: AsyncIterable<Run>): Promise<Omit<Status, "feed" | "competition">> {
  const status: Omit<Status, "feed" | "competition"> = {
    lastRun: null,
    lastSuccessAt: null,
    lastError: null,
    failingSince: null,
    runsSinceSuccess: RUNS_READ,
    runsSinceError: RUNS_READ,
  };
  let count = 0;
  for await (const { ranAt, outcome } of runs) {
    const failure = failureOf(outcome);
    status.lastRun ??= lastRunOf({ ranAt, outcome });
    if (failure === null && status.lastSuccessAt === null) Object.assign(status, { lastSuccessAt: ranAt, runsSinceSuccess: count });
    if (failure !== null && status.lastError === null) Object.assign(status, { lastError: { at: ranAt, error: failure, fixtureCodes: failedMatchesOf(outcome) }, runsSinceError: count });
    // Newest first, so each failure before the last success is met pushes it back.
    if (failure !== null && status.lastSuccessAt === null) status.failingSince = ranAt;
    count += 1;
    if ((status.lastSuccessAt !== null && status.lastError !== null) || count === RUNS_READ) break;
  }
  return status;
}
