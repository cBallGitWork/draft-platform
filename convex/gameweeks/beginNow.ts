import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { leagueOpens } from "../leagues/leagueOpens";
import { everyLeague } from "../shared/cappedRead";
import { LIVE_WINDOW_MS } from "../football/feed/dueMatches";
import { byKickoff, gameweekFixtures } from "../football/matches/fixtures";
import { isTestGameweek } from "../shared/testGameweeks";
import { isLocked } from "./deadline";
import { matchOver } from "./gameweekEnd";
import { passedDeadlineOf, passedDeadlinesOf } from "./passedDeadlines";
import { recordPassedDeadline } from "./recordPassedDeadline";
import { leagueDeadlineOf } from "./leagueDeadlines";
import { afterKickoffsMoved, defaultDeadlines } from "./setDeadline";

// Taking a whole gameweek past its deadline and kickoffs at once, for test mode on staging (spec/20
// S20.48, S20.50; e2e/startGameweek.ts), and finding the one still to be finished.

/** Every league that opens. */
export async function openLeagues(ctx: QueryCtx): Promise<Doc<"leagues">[]> {
  return (await everyLeague(ctx, "so test mode would leave some behind")).filter(leagueOpens);
}

/** Begins the gameweek at `now` in every league, whatever its deadline rule, with every match still
 *  to come kicking off now, a millisecond apart so they keep their order (a man whose club plays
 *  twice plays in the first). Each open league's deadline is recorded first, so it stands over the
 *  kickoffs moved: now, or its own where that has passed, so a league made since stays out of the
 *  gameweek (gameweekScorer/gameweekScores.ts `scoredSinceMade`). The recorder passes those leagues over, so the caller asks the auto team and
 *  keeps the stars in each league recorded here, its row's `recordedAt` being `now`. */
export async function beginNow(ctx: MutationCtx, gameweek: number, now: number): Promise<void> {
  for (const { _id: leagueId } of await openLeagues(ctx)) {
    if ((await passedDeadlineOf(ctx, leagueId, gameweek)) !== null) continue;
    const own = (await leagueDeadlineOf(ctx, leagueId))(gameweek);
    await recordPassedDeadline(ctx, leagueId, gameweek, own !== null && isLocked(own, now) ? own : now, now);
  }
  const toCome = byKickoff(await gameweekFixtures(ctx, gameweek, "some would never kick off")).filter(({ kickoff }) => kickoff !== null && kickoff > now);
  for (const [index, { _id }] of toCome.entries()) await ctx.db.patch("fixtures", _id, { kickoff: now - (toCome.length - 1 - index) });
  await afterKickoffsMoved(ctx, gameweek);
}

/** The earliest gameweek begun, by the default deadline or in any league, with a match not yet over,
 *  or null with none. `resultsMissing` when one of those matches kicked off longer ago than a match
 *  is read live, so its real result is still to load, unless test mode has the gameweek already. */
export async function earliestUnfinished(ctx: QueryCtx, now: number): Promise<{ gameweek: number; resultsMissing: boolean } | null> {
  const begun = new Set((await defaultDeadlines(ctx)).filter(({ deadline }) => isLocked(deadline, now)).map(({ gameweek }) => gameweek));
  for (const { _id } of await openLeagues(ctx)) for (const gameweek of (await passedDeadlinesOf(ctx, _id)).keys()) begun.add(gameweek);
  for (const gameweek of [...begun].sort((one, other) => one - other)) {
    const kickoffs: number[] = [];
    for (const match of await gameweekFixtures(ctx, gameweek, "whether its last match is over can't be told")) {
      if (match.kickoff !== null && (await matchOver(ctx, match)) === null) kickoffs.push(match.kickoff);
    }
    if (kickoffs.length === 0) continue;
    return { gameweek, resultsMissing: Math.min(...kickoffs) < now - LIVE_WINDOW_MS && !(await isTestGameweek(ctx, gameweek)) };
  }
  return null;
}
