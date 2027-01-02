import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { matchdayMargins } from "../admin/platformSettings";
import { leagueDeadlineOf } from "../gameweeks/leagueDeadlines";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { scoredGameweeksOf } from "../gameweeks/usedGameweeks";
import { gameModeOf } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import { takeAllOrThrow } from "../shared/cappedRead";
import { premierLeagueOnly } from "../shared/competitions";
import { CURRENT_FIXTURES_MOST } from "../football/matches/fixtures";
import { memberOf } from "../shared/leagueAccess";
import { HOUR_MS } from "../shared/time";
import { statusOf } from "../stats/matchRecordReads";
import { scheduleOf } from "../table/playedFixtures";
import { heldClock, NEAR_BEFORE_MS, SAME_DAY_AFTER_MS, type HeldClock } from "./homeAt";

// What league home tells the time by (#1550): which gameweek is this, and which matchday is open.
// A query may not read the clock, and one taking the minute runs again, uncached, every minute for
// every open screen (#2005), so this sends the times and the screen judges them at its minute
// (homeAt.ts's `clockAt`); it takes only the hour, for which matches are near. League home's reads
// of the table, the moves and the Vidiprinter take what `clockAt` says (leagueHome.ts) and are read
// again only when their data changes. homeAt.ts puts them together.

/** League home's times for any minute of the hour starting at `hour`: the league's head-to-head
 *  gameweeks, or in total points the gameweeks it scores (S12.22), with their deadlines, the
 *  matchday margins, and the matches kicking off near. For anyone with a part in the league. */
export const clockOf = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldClock,
  handler: async (ctx, { leagueId, hour }) => {
    const { league } = await memberOf(ctx, leagueId);
    const season = await seasonRules(ctx, leagueId);
    const gameweeks = gameModeOf(season.latest).hasMatchups
      ? (await scheduleOf(ctx, league, season)).map(({ gameweek }) => gameweek)
      : scoredGameweeksOf(league, await seasonGameweekCount(ctx));
    const deadlineOf = await leagueDeadlineOf(ctx, leagueId);
    const margins = await matchdayMargins(ctx);
    return {
      gameweeks: gameweeks.map((gameweek) => ({ gameweek, deadline: deadlineOf(gameweek) })),
      margins,
      // Once the league's season is over the matches near are a later season's, none its own (#4499).
      matches: (await finishedSeasonOf(ctx, leagueId)) === null ? await nearMatches(ctx, hour, margins) : [],
    };
  },
});

/** The matches `clockAt` may look at in any minute of the hour starting at `hour`, each with its
 *  full-time read: up to `beforeMs` to come, or kicked off within NEAR_BEFORE_MS and `afterMs`
 *  before, and those later on a UK day one of them is on (homeAt.ts's `clockAt`). */
async function nearMatches(ctx: QueryCtx, hour: number, margins: HeldClock["margins"]): Promise<HeldClock["matches"]> {
  const near = await takeAllOrThrow(
    ctx.db
      .query("fixtures")
      .withIndex("by_kickoff", (q) => q.gt("kickoff", hour - NEAR_BEFORE_MS - margins.afterMs).lte("kickoff", hour + HOUR_MS + margins.beforeMs + SAME_DAY_AFTER_MS))
      .filter(premierLeagueOnly),
    NEAR_MATCHES_MOST,
    `More than ${NEAR_MATCHES_MOST} matches kick off near ${hour}, so league home's matchday would be cut short`,
  );
  const inPlay = near.filter(
    (fixture): fixture is Doc<"fixtures"> & { gameweek: number; kickoff: number } =>
      fixture.droppedAt === undefined && fixture.gameweek !== null && fixture.kickoff !== null,
  );
  return Promise.all(
    inPlay.map(async ({ fixtureId, gameweek, kickoff }) => ({ gameweek, fixtureId, kickoff, fullTimeAt: (await statusOf(ctx, fixtureId))?.fullTimeAt ?? null })),
  );
}

/** The most matches kicking off in the few days around a matchday: a season's, as test mode plays
 *  gameweek after gameweek in one day (S20.26). More throws, never a silent cut. */
const NEAR_MATCHES_MOST = CURRENT_FIXTURES_MOST;
