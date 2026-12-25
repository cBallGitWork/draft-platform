import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { AVAILABILITIES } from "../availability/availabilities";
import { heldGameweeksSeason } from "../gameweeks/seasonGameweeks";
import { takeAllOrThrow } from "../shared/cappedRead";
import { memberOf } from "../shared/leagueAccess";
import { availabilityFrom, chipFlagFrom, chipFlagShape, clubsPlayingNext, flagFrom, UNFLAGGED } from "../shared/playerAvailability";
import { clubsByCode, currentClubs, currentPlayersAt, isCurrent, playerByCode } from "../football/clubs/players";
import { nextFixture, nextFixturesOf } from "../squads/teamSquad";
import { LISTED_PLAYERS_MOST } from "./playersList";

// What Scouting's list shows beside each player's figures (its approved picture): his club's next
// matches, whether he is out, doubtful or has no game, and, on the title plate, how far into the season the
// figures go. Each is asked for once, never with a page, a filter or a sort, and apart from the
// list itself, so a kickoff passing or a man's injury never sends the whole list again.

const clubAhead = v.object({ clubCode: v.number(), nextFixtures: v.array(nextFixture) });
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
    const codes = new Set((await currentClubs(ctx)).map(({ code }) => code));
    const next = await nextFixturesOf(ctx, codes, hour, clubsByCode(ctx));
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
      clubs: [...codes].map((clubCode) => ({ clubCode, nextFixtures: next.get(clubCode) ?? [] })),
    };
  },
});

const flaggedPlayer = chipFlagShape.extend({ playerCode: v.number() });
const FLAGS = AVAILABILITIES.filter((each) => each !== UNFLAGGED);

/** Every current player who is out or doubtful, by the admin's setting over the feed's, or has no
 *  game (S05.57): only they are read, off the index and by club, never every player. */
export const flagged = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(flaggedPlayer),
  handler: async (ctx, { leagueId }) => {
    await memberOf(ctx, leagueId);
    const tooMany = (what: string) => `More than ${LISTED_PLAYERS_MOST} ${what}, so some flags would go missing`;
    const settings = new Map(
      (await takeAllOrThrow(ctx.db.query("availabilitySettings"), LISTED_PLAYERS_MOST, tooMany("availability settings are held"))).map((row) => [row.code, row]),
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
    const read = new Set(byFeed.map(({ code }) => code));
    // One the admin has ruled out himself, whom the feed says can play.
    const byAdmin = await Promise.all([...settings.keys()].filter((code) => !read.has(code)).map((code) => playerByCode(ctx, code)));
    const flaggedRead = [...byFeed, ...byAdmin.filter((player) => player !== null)];
    // Every man at a club with no match in the gameweek still to play, who has no game if he can play.
    const clubsPlaying = await clubsPlayingNext(ctx);
    const idle = clubsPlaying === null ? [] : (await currentClubs(ctx)).filter(({ code }) => !clubsPlaying.has(code));
    const listed = new Set(flaggedRead.map(({ code }) => code));
    const atIdleClubs = (await Promise.all(idle.map(({ code }) => currentPlayersAt(ctx, code)))).flat().filter(({ code }) => !listed.has(code));
    return [...flaggedRead, ...atIdleClubs]
      .filter(isCurrent)
      .map((player) => ({
        playerCode: player.code,
        ...chipFlagFrom(flagFrom(player, availabilityFrom(player, settings.get(player.code) ?? null)), player.clubCode, clubsPlaying),
      }))
      .filter((flag) => flag.availability !== UNFLAGGED || flag.noGame);
  },
});
