import { v } from "convex/values";
import { HOUR_MS, MINUTE_MS } from "../../shared/time";

// How often each feed the app reads is run, and how long past that the feeds page (spec/15) calls
// it late: the app's own schedule, not a league's rule, so constants with one home. crons.ts runs
// each scheduled feed from here, so the page judges lateness by the schedule that actually runs.

/** The live tick's side reads (#522), each a feed with its own run table, as its failures are its
 *  own: they never stop a match's points (admin/sideRuns.ts). */
export const SIDE_FEEDS = ["teamSheets", "teamStats", "thresholdSteps"] as const;

/** Sportmonks' reads run for each competition on its list that is on (#1414), each its own row on
 *  the feeds page (football/feed/). */
export const SPORTMONKS_FEEDS = ["sportmonks", "sportmonksLive"] as const;
export type SportmonksFeed = (typeof SPORTMONKS_FEEDS)[number];

/** The feeds with a run row, and so a row on the feeds page, for each competition that is on (#1414):
 *  Sportmonks' two above, its late stats, which keep the match stats feed's name (#3457), and its
 *  positions read, for each marked for it (#1427). */
const PER_COMPETITION_FEEDS = [...SPORTMONKS_FEEDS, "matchStats", "sportmonksPositions"] as const;
type PerCompetitionFeed = (typeof PER_COMPETITION_FEEDS)[number];
export const isPerCompetition = (feed: Feed): feed is PerCompetitionFeed => (PER_COMPETITION_FEEDS as readonly Feed[]).includes(feed);

/** The feeds, each a sync or tick with its own run table. */
export const FEEDS = ["matchStats", ...SIDE_FEEDS, ...SPORTMONKS_FEEDS, "sportmonksPositions"] as const;
export type Feed = (typeof FEEDS)[number];
/** A feed, as a function's argument or a saved field takes one. */
export const feedValidator = v.union(...FEEDS.map((feed) => v.literal(feed)));
export const sideFeedValidator = v.union(...SIDE_FEEDS.map((feed) => v.literal(feed)));

/** What the admin's failure email can be about, each with its own once-a-day slot
 *  (admin/feedFailureEmails.ts): a feed, or a league the football feed skipped for broken rules, so a
 *  skip's email never hides a real football failure's that day (#980). */
export const FAILURE_EMAIL_KINDS = [...FEEDS, "skippedLeague"] as const;
export type FailureEmailKind = (typeof FAILURE_EMAIL_KINDS)[number];
export const failureEmailKindValidator = v.union(...FAILURE_EMAIL_KINDS.map((kind) => v.literal(kind)));

/** What the feeds page and the admin's failure email call each feed, and where its data comes
 *  from; `when`, for one that brings data only at times. The positions and side-read names are Craig's (31 Oct 2026, #522). */
export const FEED_NAMES: Record<Feed, { name: string; source: string; when?: string }> = {
  matchStats: { name: "Match stats", source: "Sportmonks", when: "after full time" },
  teamSheets: { name: "Team sheets before kickoff", source: "Sportmonks", when: "in the hour before each match" },
  teamStats: { name: "Team stats", source: "Sportmonks", when: "during matches and after full time" },
  thresholdSteps: { name: "Threshold lines", source: "live stats", when: "during matches" },
  // Each competition's run is its own row, named after this with the competition's name (#1414).
  sportmonks: { name: "Clubs, players and fixtures", source: "Sportmonks" },
  sportmonksLive: { name: "Live matches", source: "Sportmonks", when: "during matches" },
  sportmonksPositions: { name: "Positions", source: "Sportmonks line-ups" },
};

/** Each feed's run table: one row a run, newest last. */
export const FEED_RUN_TABLES = {
  matchStats: "matchStatsSyncs",
  teamSheets: "teamSheetsRuns",
  teamStats: "teamStatsRuns",
  thresholdSteps: "thresholdStepsRuns",
  sportmonks: "sportmonksSyncs",
  sportmonksLive: "sportmonksLiveTicks",
  sportmonksPositions: "sportmonksPositionsSyncs",
} as const satisfies Record<Feed, string>;

/** A run's interval, as `crons.interval` takes it. */
export type Every = { readonly hours: number } | { readonly minutes: number };

/** A cron's interval, and how long past it a feed with no success is still on time: a run's own
 *  length, and the tick Convex skips while the one before it still runs. */
export type FeedSchedule = { readonly every: Every; readonly graceMs: number };

/** The live tick's, which schedules its next a minute on near matches, not a cron
 *  (stats/liveTicks.ts): one reading several matches can outrun its minute. Its side reads run on
 *  it, so they are late by it too. */
const LIVE_TICK = { every: { minutes: 1 }, graceMs: 4 * MINUTE_MS } as const satisfies FeedSchedule;

/** The clubs, players and fixtures' six hours: a run reads in a minute or two. */
const SIX_HOURLY = { every: { hours: 6 }, graceMs: 30 * MINUTE_MS } as const satisfies FeedSchedule;

/** The UK hour the daily runs start (Craig, 5 Nov 2026, #1194): early, so a weekend's starts count
 *  before the next deadline. */
export const DAILY_RUN_UK_HOUR = 6;

/** The UTC hours crons.ts fires them at, as its cron string: 06:00 UK is one of them in winter and
 *  the other in summer, and each run's `daily` does nothing at the wrong one. */
export const DAILY_RUN_CRON = `0 ${DAILY_RUN_UK_HOUR - 1},${DAILY_RUN_UK_HOUR} * * *`;

/** Daily at 06:00 UK time, the positions read's. crons.ts fires at 05:00
 *  and 06:00 UTC and only the one at 06:00 UK runs, so across a clock change two runs are 23 or 25
 *  hours apart; a run takes minutes, and one with matches left carries on at once. */
const DAILY_AT_SIX = { every: { hours: 24 }, graceMs: 2 * HOUR_MS } as const satisfies FeedSchedule;

/** How often each feed runs. */
export const FEED_SCHEDULES = {
  // Late stats, every 10 minutes (spec/20): a run is one call for each competition with a match due.
  matchStats: { every: { minutes: 10 }, graceMs: 10 * MINUTE_MS },
  teamSheets: LIVE_TICK,
  teamStats: LIVE_TICK,
  thresholdSteps: LIVE_TICK,
  // A run is three calls (#1391).
  sportmonks: SIX_HOURLY,
  sportmonksLive: LIVE_TICK,
  // Spec/06 `S06.8`.
  sportmonksPositions: DAILY_AT_SIX,
} as const satisfies Record<Feed, FeedSchedule>;

/** How long a scheduled feed may go without a success before it is late, until the admin sets its
 *  expected gap (S15.10). */
export function lateAfterMs({ every, graceMs }: FeedSchedule): number {
  return everyMs(every) + graceMs;
}

/** The site setting holding a feed's expected gap in minutes, the admin's to set (S15.10). */
export const lateAfterSetting = <F extends Feed>(feed: F) => `${feed}LateAfterMinutes` as const;
export type LateAfterSetting = `${Feed}LateAfterMinutes`;

/** An interval in milliseconds. */
export function everyMs(every: Every): number {
  return "hours" in every ? every.hours * HOUR_MS : every.minutes * MINUTE_MS;
}

/** The league jobs whose failure emails the admin (#2874): those that change a real league's saved
 *  data or points, Craig's "waiver runs, trade closes, the live tick and gameweek scoring" (10 Dec
 *  2026), the draft's own: an auto-pick, a pick's clock starting and the draft's end (S04.36), its
 *  start at its date, and its undrafted players going on waivers; and at a deadline, the auto team
 *  (spec/09), the lineups kept on deadline letters as they locked (S16.15) and the stars kept
 *  (S05.66). Each has its own once-a-day slot in each league (admin/leagueJobEmails.ts). */
export const LEAGUE_JOBS = [
  "waiverRun",
  "tradeClose",
  "liveScores",
  "gameweekScoring",
  "autoPick",
  "pickClock",
  "draftEnd",
  "draftStart",
  "undraftedWaivers",
  "autoTeam",
  "deadlineLetters",
  "deadlineStars",
] as const;
export type LeagueJob = (typeof LEAGUE_JOBS)[number];
export const leagueJobValidator = v.union(...LEAGUE_JOBS.map((job) => v.literal(job)));

/** What the admin's email says went wrong in a league, as its subject has it: "<this> in <league>".
 *  Wording for Craig to change in the pull request. */
export const LEAGUE_JOB_FAILED: Record<LeagueJob, string> = {
  waiverRun: "waivers delayed",
  tradeClose: "a trade couldn't be made",
  liveScores: "live scores failed",
  gameweekScoring: "gameweek scoring failed",
  autoPick: "auto-pick failed",
  pickClock: "a pick's clock couldn't start",
  draftEnd: "the draft couldn't end",
  draftStart: "the draft couldn't start",
  undraftedWaivers: "undrafted players weren't put on waivers",
  autoTeam: "Away mode failed",
  deadlineLetters: "deadline letters failed",
  deadlineStars: "keeping stars at the deadline failed",
};

/** What the admin's failure email calls each kind: a feed's own name, or the skipped league's. */
export const FAILURE_EMAIL_NAMES: Record<FailureEmailKind, { name: string; source: string; when?: string }> = {
  ...FEED_NAMES,
  skippedLeague: { name: "A league's step in the football feed", source: "the league's saved rules" },
};

/** A feed's name, with its competition's where it reads one (#1414), as the feeds page and the
 *  admin's failure email both say it. Wording for Craig to change in the pull request. */
export function feedNameOf(feed: FailureEmailKind, competition: string | null | undefined): { name: string; source: string } {
  const { name, source, when } = FAILURE_EMAIL_NAMES[feed];
  return { name: competition ? `${name}: ${competition}` : name, source: when === undefined ? source : `${source}, ${when}` };
}
