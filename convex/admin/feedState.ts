import { v, type Infer } from "convex/values";
import { inPremierLeague } from "../shared/competitions";
import type { Feed } from "../football/feed/feedSchedule";
import { earliestOf } from "../gameweeks/deadline";
import { MINUTE_MS, WEEK_MS } from "../shared/time";
import type { FeedsOwed, FeedsRead, FeedsReport } from "./feeds";

// How the feeds page (spec/15) judges one feed from its runs: a feed that stops silently is the
// failure to catch, so one with no success for longer than its expected gap, the admin's to set,
// is late (S15.10).

/** Fine; late (no success for longer than its expected gap); failing (its last run failed);
 *  not running yet (no run on record); between seasons (its last run found no matches in the
 *  summer, #66). */
export const feedState = v.union(
  v.literal("fine"),
  v.literal("betweenSeasons"),
  v.literal("late"),
  v.literal("failing"),
  v.literal("notRunningYet"),
);
export type FeedState = Infer<typeof feedState>;

/** A run's outcome as each run table records it: a sync or tick that reads matches lists each, and
 *  one that reads scores lists the matches whose score it couldn't read. */
export type RunOutcome =
  | {
      ok: true;
      matches?: readonly ({ ok: true } | { ok: false; error: string; fixtureCode?: number; waiting?: true })[];
      scores?: { problems: readonly { problem: string; fixtureCode?: number }[] };
      betweenSeasons?: true;
    }
  | { ok: false; error: string };

/** Why a run failed, or null if it didn't. A run that read matches fails if any match failed, and
 *  one that read scores fails on its score problems, every one named, as a failed match does, so the feeds page
 *  shows it and the admin is emailed (S15.1; Craig, 13 Nov 2026, on #904): a feed refusing every
 *  match still leaves a run marked ok. */
export function failureOf(outcome: RunOutcome): string | null {
  if (!outcome.ok) return outcome.error;
  const failed = outcome.matches?.find((match) => !match.ok);
  if (failed !== undefined && !failed.ok) return failed.error;
  const problems = outcome.scores?.problems ?? [];
  return problems.length === 0 ? null : problems.map(({ problem }) => problem).join(" and ");
}

/** How long a goal can go without its score before the admin is emailed (`S15.23`). */
export const GOAL_SCORE_WAIT_MS = 5 * MINUTE_MS;

/** Whether a run has a match failing only because a goal has no score yet (`S15.23`). */
export const anyWaiting = (outcome: RunOutcome): boolean => outcome.ok && (outcome.matches ?? []).some((match) => !match.ok && match.waiting === true);

/** A run without its waiting matches, so only its other failures email the admin (`S15.23`). */
export function withoutWaiting(outcome: RunOutcome): RunOutcome {
  return outcome.ok && outcome.matches !== undefined ? { ...outcome, matches: outcome.matches.filter((match) => match.ok || match.waiting !== true) } : outcome;
}

/** The matches a failed run's reason is about, so the feeds page links to each (S15.5): the match
 *  that failed, or each whose score couldn't be read. None when the run failed whole. */
export function failedMatchesOf(outcome: RunOutcome): number[] {
  if (!outcome.ok) return [];
  const failed = outcome.matches?.find((match) => !match.ok);
  const about = failed === undefined ? (outcome.scores?.problems ?? []) : [failed];
  return about.flatMap((each) => ("fixtureCode" in each && each.fixtureCode !== undefined ? [each.fixtureCode] : []));
}

/** `judgeFeed`'s `owedSince` for a feed that always owes a success. Otherwise it is when the feed
 *  began to owe one (the live tick: the live match's kickoff), or null while it owes none. */
export const ALWAYS_OWED = Number.NEGATIVE_INFINITY;

export type FeedRuns = {
  /** The newest run's start, why it failed, and whether it found the feed between seasons; null
   *  with no run on record. */
  lastRun: { ranAt: number; failure: string | null; betweenSeasons?: boolean } | null;
  lastSuccessAt: number | null;
};

/** A feed's state at `now`: late once it has owed a success for longer than `lateAfterMs`, its
 *  expected gap (S15.10). */
export function judgeFeed(
  { lastRun, lastSuccessAt }: FeedRuns,
  lateAfterMs: number,
  owedSince: number | null,
  now: number,
): FeedState {
  if (lastRun !== null && lastRun.failure !== null) return "failing";
  if (lastRun?.betweenSeasons === true) return "betweenSeasons";
  const from = lateFrom(lastSuccessAt, lateAfterMs, owedSince);
  if (from !== null && now > from) return "late";
  return lastRun === null ? "notRunningYet" : "fine";
}

/** The moment a feed becomes late with no success before it, or null while it owes none. */
function lateFrom(lastSuccessAt: number | null, lateAfterMs: number, owedSince: number | null): number | null {
  if (owedSince === null) return null;
  const since = Math.max(lastSuccessAt ?? owedSince, owedSince);
  return since === ALWAYS_OWED ? null : since + lateAfterMs;
}

/** Since when a feed that needs the admin has been in `state`: failing, from the first run that failed
 *  after its last success; late, from when it was due. Null for any other, or where that isn't held. */
function stateSinceOf(row: FeedsRead["feeds"][number], state: FeedState, owed: FeedsOwed): number | null {
  if (state === "failing") return row.failingSince;
  return state === "late" ? lateFrom(row.lastSuccessAt, row.lateAfterMs, owedSinceOf(row.feed, row.competitionId, owed)) : null;
}

/** One feed's row judged at `owed.now`, against its expected gap: the page's, and the late email's
 *  (feeds.ts's `emailLateFeeds`). */
export function stateOfRow({ feed, competitionId, lastRun, lastSuccessAt, lateAfterMs }: FeedsRead["feeds"][number], owed: FeedsOwed): FeedState {
  return judgeFeed({ lastRun, lastSuccessAt }, lateAfterMs, owedSinceOf(feed, competitionId, owed), owed.now);
}

/** From when `feed` (one run a competition at a time, `competitionId`'s) owes a success at `owed.now`. */
function owedSinceOf(feed: Feed, competitionId: number | undefined, { owedSince, liveKickoffs, unlockedFrom }: FeedsOwed): number | null {
  if (feed === "matchStats") return unlockedFrom.find(({ competition }) => competition === competitionId)?.fullTimeAt ?? null;
  if (feed === "teamSheets") return owedSince.teamSheets;
  // These two run on Sportmonks' live tick, so each owes one as it does, for the Premier League's alone.
  if (feed === "teamStats" || feed === "thresholdSteps") return earliestOf(liveKickoffs.filter(inPremierLeague).map((match) => match.kickoff));
  if (feed === "sportmonksLive") return earliestOf(liveKickoffs.filter((match) => match.competition === competitionId).map((match) => match.kickoff));
  return ALWAYS_OWED;
}

/** How long a stat correction after the lock stays on the page (S15.11). */
const CORRECTION_LISTED_MS = WEEK_MS;

/** The page at `owed.now`, each feed's status judged against it (#2500) and the corrections past
 *  their 7 days left out: what the screen shows, put together in the browser from the clock-free
 *  read and the minute's. */
export function feedsReportAt({ feeds, ...read }: FeedsRead, owed: FeedsOwed): FeedsReport {
  const { now, behind, moreBehind } = owed;
  const corrections = read.corrections.filter(({ seenAt }) => seenAt > now - CORRECTION_LISTED_MS);
  return {
    corrections,
    skippedLeagues: read.skippedLeagues,
    // Newest first, so once one read is too old, every one past them is too.
    moreCorrections: read.moreCorrections && corrections.length === read.corrections.length,
    now,
    behind,
    moreBehind,
    feeds: feeds.map((row) => {
      const state = stateOfRow(row, owed);
      return {
        feed: row.feed,
        ...(row.competition === undefined ? {} : { competition: row.competition }),
        state,
        stateSince: stateSinceOf(row, state, owed),
        lastRunAt: row.lastRun?.ranAt ?? null,
        lastSuccessAt: row.lastSuccessAt,
        lastError: row.lastError,
        emailedAt: row.emailedAt,
      };
    }),
  };
}
