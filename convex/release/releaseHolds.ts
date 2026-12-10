import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalQuery, type QueryCtx } from "../_generated/server";
import type { ScheduledMatch } from "../gameweeks/deadline";
import { leagueDeadlinesIn, scheduledMatches } from "../gameweeks/leagueDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { scoredGameweeksOf } from "../gameweeks/usedGameweeks";
import { everyLeague } from "../shared/cappedRead";
import { londonDay } from "../shared/moments";

// What holds the morning's move up to live besides a match (spec/20, S20.33; #2877): a league's
// draft scheduled for the day or still running, or a league's first deadline falling on it.
// scripts/promote.mjs reads it from the live deployment. Counts only, never a league's name:
// promote's log is public.

const releaseHoldsShape = v.object({
  /** Drafts whose start is set for the London day. */
  draftsToday: v.number(),
  /** Drafts started and not yet over, paused ones too. */
  draftsRunning: v.number(),
  /** Leagues whose first scored gameweek's deadline falls on the London day. */
  firstDeadlinesToday: v.number(),
});
export type ReleaseHolds = Infer<typeof releaseHoldsShape>;

/** A started draft is over once its clock goes (convex/schema/draft.ts). */
const isRunning = (draft: Doc<"drafts">) => draft.started !== undefined && draft.clock !== undefined;

/** The league's first deadline that counts: its first scored gameweek's, null while it scores none or has no kickoff held. */
async function firstDeadline(ctx: QueryCtx, league: Doc<"leagues">, matches: readonly ScheduledMatch[], count: number) {
  const [first] = scoredGameweeksOf(league, count);
  if (first === undefined) return null;
  return (await leagueDeadlinesIn(ctx, league._id, matches)).get(first) ?? null;
}

/** What holds a release on the London day `now` falls on. `now` is the caller's: a query doesn't read the clock. */
export const today = internalQuery({
  args: { now: v.number() },
  returns: releaseHoldsShape,
  handler: async (ctx, { now }) => {
    const day = londonDay(now);
    const onDay = (at: number | null | undefined) => at !== null && at !== undefined && londonDay(at) === day;
    const matches = await scheduledMatches(ctx);
    const count = await seasonGameweekCount(ctx);
    const holds: ReleaseHolds = { draftsToday: 0, draftsRunning: 0, firstDeadlinesToday: 0 };
    for (const league of await everyLeague(ctx, "so a draft or first deadline could be missed and live moved up under it")) {
      if (league.deletion) continue;
      const draft = await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", league._id)).unique();
      if (draft && onDay(draft.startsAt)) holds.draftsToday++;
      if (draft && isRunning(draft)) holds.draftsRunning++;
      if (onDay(await firstDeadline(ctx, league, matches, count))) holds.firstDeadlinesToday++;
    }
    return holds;
  },
});
