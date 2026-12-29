import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { fixtureByCode } from "../football/matches/fixtures";
import { PLAYER_RECORDS_MOST } from "./matchRecords";

// A player's match records this season, each with its match: the matches his card lists
// (scoredMatches.ts) and his season points (seasonPoints.ts) both read his season from here, so
// both count the same matches.

/** One of his records this season, with its match and the gameweek it was played in. */
export type SeasonRecord = { record: Doc<"playerMatchStats">; fixture: Doc<"fixtures">; gameweek: number };

/** Reads a match by its code, or null while the football sync holds none: `fixtureByCode`, or one
 *  that reads each match once across many players. */
export type FixtureReader = (code: number) => Promise<Doc<"fixtures"> | null>;

/** His Premier League records in `season`, by the year it starts, and no others read: the season
 *  totals, points and stars added up from them are that competition's alone, whatever others he has
 *  played in (S20.42), and his past seasons cost nothing. `cutShort` names what reading only some of
 *  them would cut short. */
export function playerRecords(ctx: QueryCtx, playerCode: number, season: number, cutShort = "season"): Promise<Doc<"playerMatchStats">[]> {
  return takeAllOrThrow(
    ctx.db
      .query("playerMatchStats")
      .withIndex("by_playerCode_and_competition_and_season", (q) => q.eq("playerCode", playerCode).eq("competition", PREMIER_LEAGUE).eq("season", season)),
    PLAYER_RECORDS_MOST,
    `More than ${PLAYER_RECORDS_MOST} match records are held for player ${playerCode} in the ${season} season, so his ${cutShort} would be cut short`,
  );
}

/** A match the feed has dropped counts for nothing this season, and one with no gameweek is
 *  postponed with no new date, so not yet played. */
export const isPlayedThisSeason = (fixture: Doc<"fixtures">): fixture is Doc<"fixtures"> & { gameweek: number } =>
  fixture.droppedAt === undefined && fixture.gameweek !== null;

/** Once a league's season is over the feed has dropped all its matches, so each one with a
 *  gameweek counts (gameweekScorer/heldMatches.ts's `leagueFixtures` reads them so, #4499). */
export const isPlayedInFinishedSeason = (fixture: Doc<"fixtures">): fixture is Doc<"fixtures"> & { gameweek: number } => fixture.gameweek !== null;

/** His records in `season`, the one the matches held are for (football/matches/fixtures.ts's
 *  `heldFixturesSeason`), for whichever club, each with its match: only a match the feed still sends
 *  counts (isPlayedThisSeason). An unused substitute's match is left out, as one he
 *  wasn't named for is. */
export async function seasonRecords(ctx: QueryCtx, playerCode: number, season: number, fixtureOf?: FixtureReader): Promise<SeasonRecord[]> {
  return seasonRecordsOf(ctx, playerCode, await playerRecords(ctx, playerCode, season), fixtureOf);
}

/** `seasonRecords` from his records already read, counting the matches `counts` keeps. */
export async function seasonRecordsOf(
  ctx: QueryCtx,
  playerCode: number,
  records: readonly Doc<"playerMatchStats">[],
  fixtureOf: FixtureReader = (code) => fixtureByCode(ctx, code),
  counts = isPlayedThisSeason,
): Promise<SeasonRecord[]> {
  const withMatches = await Promise.all(
    records
      .filter((record) => record.played !== false)
      .map(async (record) => {
        const fixture = await fixtureOf(record.fixtureCode);
        // A record is filed only for a match the sync holds, so one missing is bad data.
        if (fixture === null) throw new Error(`Player ${playerCode} has a record for match ${record.fixtureCode}, which isn't held`);
        return counts(fixture) ?[{ record, fixture, gameweek: fixture.gameweek }] : [];
      }),
  );
  return withMatches.flat();
}
