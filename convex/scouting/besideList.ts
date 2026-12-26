import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { AVAILABILITIES } from "../availability/availabilities";
import { heldGameweeksSeason } from "../gameweeks/seasonGameweeks";
import { takeAllOrThrow } from "../shared/cappedRead";
import { memberOf } from "../shared/leagueAccess";
import { availabilityFrom, chipFlagFrom, chipFlagShape, flagFrom, UNFLAGGED } from "../shared/playerAvailability";
import { oneBookingAwayOf } from "../shared/bookingLine";
import { chipReadsNow, mayBeOneBookingAway } from "../shared/bookings";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { bookingLimitsOf } from "../admin/bookingLimits";
import { EVENT_STATS } from "../stats/matchRecords";
import { clubsById, currentClubs, currentPlayersAt, isCurrent, playerById } from "../football/clubs/players";
import { nextFixture, nextFixturesOf } from "../squads/teamSquad";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { currentScoutingPlayersOf, LISTED_PLAYERS_MOST } from "./playersList";
import type { ScoutingPlayer } from "./scoutingPlayers";

// What Scouting's list shows beside each player's figures (its approved picture): his club's next
// matches, whether he is out, doubtful or has no game, and, on the title plate, how far into the season the
// figures go. Each is asked for once, never with a page, a filter or a sort, and apart from the
// list itself, so a kickoff passing or a man's injury never sends the whole list again.

const clubAhead = v.object({ clubId: v.number(), nextFixtures: v.array(nextFixture) });
const clubsAhead = v.object({
  /** The season held, and the newest gameweek to have kicked off in it, live until it is final;
   *  null before either. */
  season: v.union(v.object({ startYear: v.number(), latest: v.union(v.object({ gameweek: v.number(), live: v.boolean() }), v.null()) }), v.null()),
  clubs: v.array(clubAhead),
});
export type ClubsAhead = Infer<typeof clubsAhead>;

/** Every current club's next matches through the hour starting at `hour`, and how far the season
 *  has gone. It takes the hour, never the minute, as teamSquad.ts's `ofMyTeam` does (#2008):
 *  nextFixturesAt.ts keeps the minute's. */
export const clubs = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: clubsAhead,
  handler: async (ctx, { leagueId, hour }): Promise<ClubsAhead> => {
    await memberOf(ctx, leagueId);
    const codes = new Set((await currentClubs(ctx)).map(({ clubId }) => clubId));
    const next = await nextFixturesOf(ctx, codes, hour, clubsById(ctx));
    const startYear = await heldGameweeksSeason(ctx);
    const newest =
      startYear === undefined
        ? null
        : await ctx.db
            .query("gameweekStarts")
            .withIndex("by_season_and_gameweek", (q) => q.eq("season", startYear))
            .order("desc")
            .first();
    return {
      season: startYear === undefined ? null : { startYear, latest: newest === null ? null : { gameweek: newest.gameweek, live: newest.finalAt === undefined } },
      clubs: [...codes].map((clubId) => ({ clubId, nextFixtures: next.get(clubId) ?? [] })),
    };
  },
});

const flaggedPlayer = chipFlagShape.extend({ playerId: v.number() });
const FLAGS = AVAILABILITIES.filter((each) => each !== UNFLAGGED);

/** Every current player who is out or doubtful, by the admin's setting over the feed's, has no game
 *  (S05.57) or is one booking from a ban (S05.60): the flagged are read off the index and by club,
 *  and only the men whose season totals could put them one booking away have their records read. */
export const flagged = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(flaggedPlayer),
  handler: async (ctx, { leagueId }) => {
    await memberOf(ctx, leagueId);
    const tooMany = (what: string) => `More than ${LISTED_PLAYERS_MOST} ${what}, so some flags would go missing`;
    const settings = new Map(
      (await takeAllOrThrow(ctx.db.query("availabilitySettings"), LISTED_PLAYERS_MOST, tooMany("availability settings are held"))).map((row) => [row.playerId, row]),
    );
    const byFeed = (
      await Promise.all(
        FLAGS.map((flag) =>
          takeAllOrThrow(
            ctx.db.query("players").withIndex("by_droppedAt_and_availability", (q) => q.eq("droppedAt", undefined).eq("availability", flag)),
            LISTED_PLAYERS_MOST,
            tooMany(`current players are ${flag}`),
          ),
        ),
      )
    ).flat();
    const read = new Set(byFeed.map(({ playerId }) => playerId));
    // One the admin has ruled out himself, whom the feed says can play.
    const byAdmin = await Promise.all([...settings.keys()].filter((code) => !read.has(code)).map((code) => playerById(ctx, code)));
    const flaggedRead = [...byFeed, ...byAdmin.filter((player) => player !== null)];
    // Every man at a club with no match in the gameweek still to play, who has no game if he can play.
    const { clubsPlaying, bookingLinesOf } = await chipReadsNow(ctx);
    const clubs = await currentClubs(ctx);
    const idle = clubsPlaying === null ? [] : clubs.filter(({ clubId }) => !clubsPlaying.has(clubId));
    const listed = new Set(flaggedRead.map(({ playerId }) => playerId));
    const atIdleClubs = (await Promise.all(idle.map(({ clubId }) => currentPlayersAt(ctx, clubId)))).flat().filter(({ playerId }) => !listed.has(playerId));
    const withChips = await Promise.all(
      [...flaggedRead, ...atIdleClubs].filter(isCurrent).map(async (player) => ({
        playerId: player.playerId,
        ...chipFlagFrom(flagFrom(player, availabilityFrom(player, settings.get(player.playerId) ?? null)), player.clubId, clubsPlaying, oneBookingAwayOf(await bookingLinesOf(player))),
      })),
    );
    // Every other man who can play and has a game, one booking from a ban (S05.60): only those his
    // season totals leave in reach of a limit have their records read.
    // Totals from another season hold none of this season's bookings.
    const limits = await bookingLimitsOf(ctx, PREMIER_LEAGUE);
    const season = await heldFixturesSeason(ctx);
    const yellowsOf = (totals: ScoutingPlayer["totals"]) => (totals?.season === season ? (totals.stats[EVENT_STATS.yellowCards] ?? 0) : 0);
    const chipped = new Set(withChips.map(({ playerId }) => playerId));
    const inReach = (await currentScoutingPlayersOf(ctx, clubs)).filter(({ playerId, totals }) => !chipped.has(playerId) && mayBeOneBookingAway(yellowsOf(totals), limits));
    const oneAway = await Promise.all(
      inReach.map(async (player) => ({
        playerId: player.playerId,
        ...chipFlagFrom({ availability: UNFLAGGED, availabilityReason: null }, player.clubId, clubsPlaying, oneBookingAwayOf(await bookingLinesOf(player))),
      })),
    );
    return [...withChips, ...oneAway].filter((flag) => flag.availability !== UNFLAGGED || flag.noGame || flag.oneBookingAway !== null);
  },
});
