import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalQuery, type QueryCtx } from "../_generated/server";
import { draftOf } from "../draft/draftRow";
import { LIVE_WINDOW_MS } from "../football/feed/dueMatches";
import { currentFixtures } from "../football/matches/fixtures";
import { scoreOf } from "../football/matches/matchScores";
import type { ScheduledMatch } from "../gameweeks/deadline";
import { leagueDeadlinesIn, scheduledMatches } from "../gameweeks/leagueDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { scoredGameweeksOf } from "../gameweeks/usedGameweeks";
import { everyLeague } from "../shared/cappedRead";
import { londonDay } from "../shared/moments";
import { HOUR_MS } from "../shared/time";

// What holds the morning's move up to live: a Premier League match on or about to kick off (spec/20,
// S20.20; #4172), a league's draft scheduled for the day or still running, or a league's first
// deadline falling on it (S20.33; #2877). scripts/promote.mjs reads it from the live deployment.
// Counts only, never a league's name: promote's log is public.

/** How long before a kickoff the move up holds off; promote.mjs says it as "within the hour". */
export const KICKOFF_GAP_MS = HOUR_MS;

const releaseHoldsShape = v.object({
  /** Premier League matches kicked off and not yet at full time. */
  matchesOn: v.number(),
  /** Premier League matches kicking off within KICKOFF_GAP_MS. */
  matchesSoon: v.number(),
  /** Drafts whose start is set for the London day. */
  draftsToday: v.number(),
  /** Drafts started and not yet over, paused ones too. */
  draftsRunning: v.number(),
  /** Leagues whose first scored gameweek's deadline falls on the London day. */
  firstDeadlinesToday: v.number(),
});
export type ReleaseHolds = Infer<typeof releaseHoldsShape>;

/** The Premier League matches that hold a release at `now`, by the site's own fixtures and scores. One
 *  past its kickoff is on until a read finds it at full time, so one no read has marked started is on
 *  too, for as long as a match is read live (LIVE_WINDOW_MS): one called off with its old kickoff still
 *  held holds no longer than that. */
async function matchHolds(ctx: QueryCtx, now: number): Promise<Pick<ReleaseHolds, "matchesOn" | "matchesSoon">> {
  const holds = { matchesOn: 0, matchesSoon: 0 };
  for (const { code, kickoff } of await currentFixtures(ctx, now + KICKOFF_GAP_MS, now - LIVE_WINDOW_MS)) {
    if (kickoff === null || (await scoreOf(ctx, code))?.state === "fullTime") continue;
    if (kickoff <= now) holds.matchesOn++;
    else holds.matchesSoon++;
  }
  return holds;
}

/** A started draft is over once its clock goes (convex/schema/draft.ts). */
const isRunning = (draft: Doc<"drafts">) => draft.started !== undefined && draft.clock !== undefined;

/** The league's first deadline that counts: its first scored gameweek's, null while it scores none or has no kickoff held. */
async function firstDeadline(ctx: QueryCtx, league: Doc<"leagues">, matches: readonly ScheduledMatch[], count: number) {
  const [first] = scoredGameweeksOf(league, count);
  if (first === undefined) return null;
  return (await leagueDeadlinesIn(ctx, league._id, matches)).get(first) ?? null;
}

/** What holds a release at `now`, or on the London day it falls on. `now` is the caller's: a query doesn't read the clock. */
export const today = internalQuery({
  args: { now: v.number() },
  returns: releaseHoldsShape,
  handler: async (ctx, { now }) => {
    const day = londonDay(now);
    const onDay = (at: number | null | undefined) => at !== null && at !== undefined && londonDay(at) === day;
    const matches = await scheduledMatches(ctx);
    const count = await seasonGameweekCount(ctx);
    const holds: ReleaseHolds = { ...(await matchHolds(ctx, now)), draftsToday: 0, draftsRunning: 0, firstDeadlinesToday: 0 };
    for (const league of await everyLeague(ctx, "so a draft or first deadline could be missed and live moved up under it")) {
      if (league.deletion) continue;
      const draft = await draftOf(ctx, league._id);
      if (draft && onDay(draft.startsAt)) holds.draftsToday++;
      if (draft && isRunning(draft)) holds.draftsRunning++;
      if (onDay(await firstDeadline(ctx, league, matches, count))) holds.firstDeadlinesToday++;
    }
    return holds;
  },
});
