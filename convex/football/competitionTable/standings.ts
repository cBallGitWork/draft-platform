import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { query, type QueryCtx } from "../../_generated/server";
import { clubRecord } from "../../schema";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { PREMIER_LEAGUE } from "../../shared/competitions";
import { currentFixtures, isPostponedFixture } from "../matches/fixtures";
import { matchOver } from "../../gameweeks/gameweekEnd";
import { adminOf, callerEmail } from "../../shared/leagueAccess";
import { clubsByCode, CURRENT_CLUBS_MOST } from "../clubs/players";
import { isPlaying, scoreOf } from "../matches/matchScores";
import { seasonPointsOverrides } from "./clubPointsOverrides";

// A competition's table for the section (spec/18 `S18.2`: "P W D L GF GA GD Pts, from Sportmonks'
// standings for each competition, not worked out by us"): the standings the six-hourly read and the
// live tick hold (sportmonksStandings.ts), provisional while the live tick's last read marked them so
// and one of the competition's matches is still being played (a read that stores full time leaves
// the mark, and no tick follows it, #4142), and
// each club's places moved since the live gameweek began (`S18.4`). A Premier League club's total
// the admin set (#898) stands over the feed's, and the table re-sorts by points, clubs level on them
// in the feed's order (Craig, 12 Nov 2026, on #1428: "Re-sort by points").

const tableRow = v.object({
  club: clubRecord,
  position: v.number(),
  played: v.number(),
  won: v.number(),
  drawn: v.number(),
  lost: v.number(),
  goalsFor: v.number(),
  goalsAgainst: v.number(),
  goalDifference: v.number(),
  points: v.number(),
  /** Places moved since the live gameweek began, up positive (spec/18, `S18.4`); null while no
   *  gameweek is live. */
  moved: v.union(v.number(), v.null()),
});

/** The table's rows, whether a match in it is still being played, and the gameweek that is live:
 *  begun, and not every one of its matches over; null between gameweeks. */
const standings = v.object({ rows: v.array(tableRow), provisional: v.boolean(), liveGameweek: v.union(v.number(), v.null()) });
type Standings = Infer<typeof standings>;

/** The Premier League's table, whether a match in it is still being played, and the places each
 *  club has moved since the live gameweek began. */
export const ofSeason = query({
  args: {},
  returns: standings,
  handler: async (ctx) => {
    await callerEmail(ctx);
    return standingsOf(ctx, PREMIER_LEAGUE, await tableLive(ctx, PREMIER_LEAGUE));
  },
});

/** A current match and its newest score, null until a feed has read one. */
export type ScoredFixture = { fixture: Doc<"fixtures">; score: Doc<"matchScores"> | null };

/** `competition`'s matches the feed still sends, each with its newest score: what the live
 *  gameweek is read from, and what a club's page reads its matches from (clubPage.ts). */
export async function scoredFixtures(ctx: QueryCtx, competition = PREMIER_LEAGUE): Promise<ScoredFixture[]> {
  const fixtures = await currentFixtures(ctx, undefined, undefined, competition);
  const scores = await Promise.all(fixtures.map(({ code }) => scoreOf(ctx, code)));
  return fixtures.map((fixture, index) => ({ fixture, score: scores[index] }));
}

/** A match begun: being played, or at full time. */
const begun = (score: Doc<"matchScores"> | null) => score !== null && (isPlaying(score.state) || score.state === "fullTime");

/** The gameweek that is live: the latest with a match begun, while any of its matches isn't over,
 *  by the rule waivers and trades use (gameweekEnd.ts's `matchOver`: an abandoned match with no new
 *  date is over, its replay isn't, and one postponed with no date never counts); null between
 *  gameweeks. */
async function liveGameweekOf(ctx: QueryCtx, scored: readonly ScoredFixture[]): Promise<number | null> {
  const started = scored.flatMap(({ fixture: { gameweek }, score }) => (gameweek !== null && begun(score) ? [gameweek] : []));
  if (started.length === 0) return null;
  const latest = Math.max(...started);
  const inIt = scored.filter(({ fixture }) => fixture.gameweek === latest && !isPostponedFixture(fixture));
  const over = await Promise.all(inIt.map(({ fixture }) => matchOver(ctx, fixture)));
  return over.some((end) => end === null) ? latest : null;
}

/** What a table shows live: the gameweek that is live, and whether one of its competition's
 *  matches is being played, without which a provisional mark is stale (#4142). */
type TableLive = { gameweek: number | null; playing: boolean };

/** No live gameweek and no match on: for a read of the table's places alone (clubPage.ts). */
export const NOT_LIVE: TableLive = { gameweek: null, playing: false };

/** `competition`'s table as it shows live now (`TableLive`). */
export async function tableLive(ctx: QueryCtx, competition: number): Promise<TableLive> {
  const scored = await scoredFixtures(ctx, competition);
  return { gameweek: await liveGameweekOf(ctx, scored), playing: scored.some(({ score }) => score !== null && isPlaying(score.state)) };
}

/** `competition`'s rows as last held, and their season: null before its first read. More clubs
 *  than any competition has throws. */
async function latestStandings(ctx: QueryCtx, competition: number): Promise<{ season: number; held: Doc<"clubStandings">[] } | null> {
  const latest = await ctx.db
    .query("clubStandings")
    .withIndex("by_competition_and_season_and_clubId", (q) => q.eq("competition", competition))
    .order("desc")
    .first();
  if (latest === null) return null;
  const held = await takeAllOrThrow(
    ctx.db.query("clubStandings").withIndex("by_competition_and_season_and_clubId", (q) => q.eq("competition", competition).eq("season", latest.season)),
    CURRENT_CLUBS_MOST,
    `More than ${CURRENT_CLUBS_MOST} clubs are held in competition ${competition}'s ${latest.season} table, so some would be left out`,
  );
  return { season: latest.season, held };
}

/** A Premier League club's points: Sportmonks' own total, and the total the admin set over it. */
const clubPointsRow = v.object({ clubCode: v.number(), sportmonks: v.number(), setTo: v.union(v.number(), v.null()) });
export type ClubPoints = Infer<typeof clubPointsRow>;

/** For the admin's Clubs tab (#3991): each club in the Premier League's table as last held, with
 *  Sportmonks' total and any total he set; none before the table's first read. */
export const clubPoints = query({
  args: {},
  returns: v.array(clubPointsRow),
  handler: async (ctx) => {
    await adminOf(ctx);
    const latest = await latestStandings(ctx, PREMIER_LEAGUE);
    if (latest === null) return [];
    const overrides = await seasonPointsOverrides(ctx, latest.season);
    return latest.held.map(({ clubId, points }) => ({ clubCode: clubId, sportmonks: points, setTo: overrides.get(clubId) ?? null }));
  },
});

/** `competition`'s table as last held, for the latest season held: empty before its first read.
 *  While `live`'s gameweek is live, each club's places moved since it began, the table's places
 *  then and now; provisional only while a match is on. A held club missing from `clubs`, or more clubs
 *  than any competition has, throws. */
export async function standingsOf(ctx: QueryCtx, competition: number, live: TableLive): Promise<Standings> {
  const liveGameweek = live.gameweek;
  const latest = await latestStandings(ctx, competition);
  if (latest === null) return { rows: [], provisional: false, liveGameweek };
  const { season, held } = latest;
  const overrides = competition === PREMIER_LEAGUE ? await seasonPointsOverrides(ctx, season) : new Map<number, number>();
  const clubOf = clubsByCode(ctx);
  // A club with no start for the live gameweek starts where it is held: its start is stamped from
  // its held place and points by the gameweek's first live rewrite (sportmonksStandings.ts), so
  // until that rewrite they still are the ones the gameweek began with. A total the admin set
  // stands at both ends (`S18.12`: it "stays until he changes it, whatever the club's results").
  const rows = await Promise.all(
    held.map(async ({ clubId, position, played, won, drawn, lost, goalsFor, goalsAgainst, goalDifference, points, gameweekStart }) => {
      const setTo = overrides.get(clubId);
      const start = gameweekStart?.gameweek === liveGameweek ? gameweekStart : { position, points };
      return {
        club: await clubOf(clubId),
        now: { feedPosition: position, points: setTo ?? points },
        start: { feedPosition: start.position, points: setTo ?? start.points ?? points },
        row: { played, won, drawn, lost, goalsFor, goalsAgainst, goalDifference, points: setTo ?? points },
      };
    }),
  );
  type Row = (typeof rows)[number];
  // The feed's order and places, unless a club's total is set: then by points, the feed's order
  // between clubs level on them, so places moved compare our table then and now (#4357).
  const resorted = held.some(({ clubId }) => overrides.has(clubId));
  const placesAt = (at: (row: Row) => { feedPosition: number; points: number }) => {
    const inFeedOrder = rows.toSorted((one, other) => at(one).feedPosition - at(other).feedPosition);
    const sorted = resorted ? inFeedOrder.toSorted((one, other) => at(other).points - at(one).points) : inFeedOrder;
    return new Map(sorted.map((row, index) => [row, resorted ? index + 1 : at(row).feedPosition]));
  };
  const placesNow = placesAt(({ now }) => now);
  const placesThen = placesAt(({ start }) => start);
  return {
    rows: [...placesNow].map(([entry, position]) => ({
      club: entry.club,
      position,
      ...entry.row,
      moved: liveGameweek === null ? null : placesThen.get(entry)! - position,
    })),
    provisional: live.playing && held.some(({ provisional }) => provisional === true),
    liveGameweek,
  };
}
