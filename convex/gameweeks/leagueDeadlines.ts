import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { latestOf, leagueDeadline, type DeadlineOf, type LeagueDeadlines, type ScheduledMatch } from "./deadline";
import { fixedDeadlinesOf } from "./passedDeadlines";
import { seasonGameweeks } from "./usedGameweeks";
import { seasonGameweekCount } from "./seasonGameweeks";
import { heldKickoffs } from "./gameweekKickoffs";
import { gameweekStartsOf, startRowsOf } from "./gameweekStarts";
import { historyOf, inForce } from "../rules/rulesHistory";

// The season's schedule as held, and each league's deadlines over it under its rules in force.

/** The season's matches as a deadline reads them, less those the football layer no longer sends:
 *  each gameweek's first and last kickoff (gameweekKickoffs.ts, #2009), never all 380, read once
 *  by a caller asking for many leagues and handed to `leagueDeadlinesIn`. */
export function scheduledMatches(ctx: QueryCtx): Promise<ScheduledMatch[]> {
  return heldKickoffs(ctx);
}

/** The latest gameweek recorded as kicked off, whichever leagues there were then, or null before any:
 *  begun in a league whose own passed deadlines aren't recorded yet, as one made mid-season. */
export const latestKickedOff = async (ctx: QueryCtx): Promise<number | null> => latestOf(await kickedOffGameweeks(ctx));

/** Every gameweek of the season recorded as kicked off, in no order: the season held, or `season`
 *  when given, by the year it starts, as a finished league's is (#4393). */
export const kickedOffGameweeks = async (ctx: QueryCtx, season?: number): Promise<number[]> => [...(await kickedOffStarts(ctx, season)).keys()];

/** `kickedOffGameweeks`, each with its first kickoff. */
export const kickedOffStarts = async (ctx: QueryCtx, season?: number): Promise<Map<number, number>> =>
  season === undefined
    ? await gameweekStartsOf(ctx, await scheduledMatches(ctx))
    : new Map((await startRowsOf(ctx, season)).map(({ gameweek, firstKickoff }) => [gameweek, firstKickoff]));

/** The league's own deadline for each of the season's gameweeks: the one recorded once it passed
 *  (#150), else the one kept when FPL stopped sending the gameweek (#202), else the one under the rule in force in it. When each begins, for its screens, refusals
 *  and recorder (#138, #139). Null where none of the gameweek's matches has a kickoff time held. */
export async function leagueDeadlines(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<LeagueDeadlines> {
  return leagueDeadlinesIn(ctx, leagueId, await scheduledMatches(ctx));
}

/** Reads one gameweek's deadline from `leagueDeadlines`'s map: null where it has none. */
export function deadlineOf(deadlines: LeagueDeadlines): DeadlineOf {
  return (gameweek) => deadlines.get(gameweek) ?? null;
}

/** `leagueDeadlines` read and wrapped in `deadlineOf`, for a caller that wants only each
 *  gameweek's deadline, never the map. */
export async function leagueDeadlineOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<DeadlineOf> {
  return deadlineOf(await leagueDeadlines(ctx, leagueId));
}

/** `leagueDeadlines` against matches already read (`scheduledMatches`), so one read serves every
 *  league. */
export async function leagueDeadlinesIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  matches: readonly ScheduledMatch[],
): Promise<LeagueDeadlines> {
  const history = await historyOf(ctx, leagueId);
  const fixed = await fixedDeadlinesOf(ctx, leagueId);
  return new Map(
    seasonGameweeks(await seasonGameweekCount(ctx)).map((gameweek) => {
      const row = inForce(history, gameweek);
      const recorded = fixed.get(gameweek) ?? null;
      return [gameweek, row === undefined ? recorded : leagueDeadline(gameweek, matches, row.rules.deadline, recorded)];
    }),
  );
}
