import { defineTable } from "convex/server";
import { v } from "convex/values";
import { failureEmailKindValidator, feedValidator, leagueJobValidator } from "../football/feed/feedSchedule";

// When the admin was last emailed that each feed failed (#319, spec/15), or that the football feed
// skipped a league (#980): one row a kind, so he
// hears at most once a day for each (admin/feedFailureEmails.ts). `emailedAt` is the start of the
// failed run it emailed for, as the next failure is measured from its run's start. A Sportmonks
// feed has one row a competition, by its league id (#1414), so one failing never quiets another's.
export const feedFailureEmailTables = {
  feedFailureEmails: defineTable({ feed: failureEmailKindValidator, competition: v.optional(v.number()), emailedAt: v.number() }).index(
    "by_feed_and_competition",
    ["feed", "competition"],
  ),
};

// When the admin was last emailed that a league job failed in a league (#2874): one row a job and
// league, so he hears at most once a day for each, as a feed's failure does (admin/leagueJobEmails.ts).
export const leagueJobEmailTables = {
  leagueJobFailureEmails: defineTable({ leagueId: v.id("leagues"), job: leagueJobValidator, emailedAt: v.number() }).index("by_leagueId_and_job", [
    "leagueId",
    "job",
  ]),
};

// Each league the football feed skips, as its rules can't be read or applied, and when it last did
// (gameweeks/deadlineRecorder.ts), for the feeds page's Leagues skipped: gone once a run reads it again.
export const skippedLeagueTables = {
  skippedLeagues: defineTable({ leagueId: v.id("leagues"), skippedAt: v.number() }).index("by_leagueId", ["leagueId"]),
};

// Each feed's status as the feeds page shows it (spec/15, #2500), kept as each run is logged
// (admin/feedStatuses.ts), so the page reads one row a feed, never its runs. One row a feed, and
// for a Sportmonks feed one a competition, by its league id, as `feedFailureEmails` keys them.
export const feedStatusTables = {
  feedStatuses: defineTable({
    feed: feedValidator,
    competition: v.optional(v.number()),
    /** The newest run's start, why it failed (null if it didn't), and whether it found the feed between seasons. */
    lastRun: v.union(v.object({ ranAt: v.number(), failure: v.union(v.string(), v.null()), betweenSeasons: v.boolean() }), v.null()),
    lastSuccessAt: v.union(v.number(), v.null()),
    /** With the matches it is about, for the page's links (S15.5); absent on a row kept before they were. */
    lastError: v.union(v.object({ at: v.number(), error: v.string(), fixtureCodes: v.optional(v.array(v.number())) }), v.null()),
    /** The first run to fail after the last success, while the last run failed; absent on a row kept
     *  before it was. */
    failingSince: v.optional(v.union(v.number(), v.null())),
    /** Runs logged since the last success's and `lastError`'s, so the page drops either once it is
     *  `RUNS_READ` runs old, as it did when it read the runs themselves. */
    runsSinceSuccess: v.number(),
    runsSinceError: v.number(),
  }).index("by_feed_and_competition", ["feed", "competition"]),
};
