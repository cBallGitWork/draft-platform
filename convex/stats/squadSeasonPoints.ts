import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { fixtureByCode } from "../football/matches/fixtures";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { leagueScoringByGameweek } from "../scoring/siteVersions";
import { readOnce } from "../shared/readOnce";
import { inTenths } from "../scoring/values";
import { leagueOverrides, matchPointsAt, pricedAtOf, seasonPointsIn, type SeasonPointsOf } from "./seasonPoints";
import { isPlayedInFinishedSeason, playerRecords, seasonRecordsOf } from "./seasonRecords";

// Season points for a few named players: the Squad tab, another team's squad and the trade figures
// (#4636). While the league plays the season held, seasonPoints.ts's kept rows. Once it is over, its
// own season's matches added up, so they match his card's total after next season's matches load.

/** `seasonPointsIn` for `only`, or in a finished league `finishedSeasonPoints`. */
export async function squadSeasonPointsIn(ctx: QueryCtx, leagueId: Id<"leagues">, only: readonly number[]): Promise<SeasonPointsOf> {
  const finished = await finishedSeasonOf(ctx, leagueId);
  return finished === null ? seasonPointsIn(ctx, leagueId, only) : finishedSeasonPoints(ctx, leagueId, finished, only);
}

/** A finished league's season points for these players: his matches in its own season, though the
 *  feed has dropped them all, added up as his card adds them (src/playerCard/gameLog.ts
 *  `seasonFigures`), each under the version in force in its own gameweek, the league's override in
 *  its place. That season's kept row is priced again under today's scoring (`rebuildPast`, S20.40),
 *  so after a patch it would part from his card. Only for a few players: Scouting's whole list would
 *  read a season's records in one query. */
async function finishedSeasonPoints(ctx: QueryCtx, leagueId: Id<"leagues">, season: number, only: readonly number[]): Promise<SeasonPointsOf> {
  const setIn = await leagueScoringByGameweek(ctx, leagueId);
  const fixtureOf = readOnce((code: number) => fixtureByCode(ctx, code));
  const overrides = new Map((await leagueOverrides(ctx, leagueId, only)).map((row) => [`${row.playerCode}:${row.fixtureCode}`, row.points]));
  const matchesOf = new Map(
    await Promise.all(only.map(async (code) => [code, await seasonRecordsOf(ctx, code, await playerRecords(ctx, code, season), fixtureOf, isPlayedInFinishedSeason)] as const)),
  );
  return (playerCode, positions, line) => {
    const at = pricedAtOf(positions, line);
    if (at === null) return null;
    const priced = (matchesOf.get(playerCode) ?? [])
      .map(({ record, fixture, gameweek }) => overrides.get(`${playerCode}:${fixture.code}`) ?? matchPointsAt(record, setIn(gameweek), at))
      .filter((points) => points !== null);
    return priced.length === 0 ? null : inTenths(priced.reduce((total, points) => total + points, 0));
  };
}
