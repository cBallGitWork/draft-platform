import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { query, type QueryCtx } from "../../_generated/server";
import { clubRecord } from "../../schema";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { PREMIER_LEAGUE } from "../../shared/competitions";
import { currentFixtures } from "../matches/fixtures";
import { adminOf, callerEmail } from "../../shared/leagueAccess";
import { clubsByCode, CURRENT_CLUBS_MOST } from "../clubs/players";
import { isPlaying, scoreOf } from "../matches/matchScores";
import { seasonPointsOverrides } from "./clubPointsOverrides";

// A competition's table for the section (spec/18 `S18.2`: "P W D L GF GA GD Pts, from Sportmonks'
// standings for each competition, not worked out by us"): the standings the six-hourly read and the
// live tick hold (sportmonksStandings.ts), provisional while a match in them is being played, and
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
 *  begun, and not every one of its matches at full time; null between gameweeks. */
const standings = v.object({ rows: v.array(tableRow), provisional: v.boolean(), liveGameweek: v.union(v.number(), v.null()) });
type Standings = Infer<typeof standings>;

/** The Premier League's table, whether a match in it is still being played, and the places each
 *  club has moved since the live gameweek began. */
export const ofSeason = query({
  args: {},
  returns: standings,
  handler: async (ctx) => {
    await callerEmail(ctx);
    return standingsOf(ctx, PREMIER_LEAGUE, liveGameweekOf(await scoredFixtures(ctx)));
  },
});

/** A current match and its newest score, null until a feed has read one. */
export type ScoredFixture = { fixture: Doc<"fixtures">; score: Doc<"matchScores"> | null };

/** The matches the feed still sends, each with its newest score: what the live gameweek is read
 *  from, and what a club's page reads its matches from (clubPage.ts). */
export async function scoredFixtures(ctx: QueryCtx): Promise<ScoredFixture[]> {
  const fixtures = await currentFixtures(ctx);
  const scores = await Promise.all(fixtures.map(({ code }) => scoreOf(ctx, code)));
  return fixtures.map((fixture, index) => ({ fixture, score: scores[index] }));
}

/** A match begun: being played, or at full time. */
const begun = (score: Doc<"matchScores"> | null) => score !== null && (isPlaying(score.state) || score.state === "fullTime");

/** The gameweek that is live: the latest with a match begun, while any of its matches isn't at full
 *  time; null between gameweeks. */
export function liveGameweekOf(scored: readonly ScoredFixture[]): number | null {
  const started = scored.flatMap(({ fixture: { gameweek }, score }) => (gameweek !== null && begun(score) ? [gameweek] : []));
  if (started.length === 0) return null;
  const latest = Math.max(...started);
  return scored.some(({ fixture: { gameweek }, score }) => gameweek === latest && score?.state !== "fullTime") ? latest : null;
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
 *  While `liveGameweek` is live, each club's places moved since it began, the feed's places then
 *  and now. A held club missing from `clubs`, or more clubs than any competition has, throws. */
export async function standingsOf(ctx: QueryCtx, competition: number, liveGameweek: number | null): Promise<Standings> {
  const latest = await latestStandings(ctx, competition);
  if (latest === null) return { rows: [], provisional: false, liveGameweek };
  const { season, held } = latest;
  const overrides = competition === PREMIER_LEAGUE ? await seasonPointsOverrides(ctx, season) : new Map<number, number>();
  const clubOf = clubsByCode(ctx);
  // A club with no start for the live gameweek has moved 0: its start is stamped from its held
  // place by the gameweek's first live rewrite (sportmonksStandings.ts), so until that rewrite the
  // held place still is the place the gameweek began with.
  const rows = await Promise.all(
    held.map(async ({ clubId, position, played, won, drawn, lost, goalsFor, goalsAgainst, goalDifference, points, gameweekStart }) => ({
      club: await clubOf(clubId),
      feedPosition: position,
      row: { played, won, drawn, lost, goalsFor, goalsAgainst, goalDifference, points: overrides.get(clubId) ?? points },
      moved: liveGameweek === null ? null : gameweekStart?.gameweek === liveGameweek ? gameweekStart.position - position : 0,
    })),
  );
  // The feed's order and places, unless a club's total is set: then by points, the feed's order
  // between clubs level on them.
  const inFeedOrder = rows.toSorted((one, other) => one.feedPosition - other.feedPosition);
  const resorted = held.some(({ clubId }) => overrides.has(clubId));
  const sorted = resorted ? inFeedOrder.toSorted((one, other) => other.row.points - one.row.points) : inFeedOrder;
  return {
    rows: sorted.map(({ club, feedPosition, row, moved }, index) => ({ club, position: resorted ? index + 1 : feedPosition, ...row, moved })),
    provisional: held.some(({ provisional }) => provisional === true),
    liveGameweek,
  };
}
