import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { seasonStartYear } from "../shared/time";
import { takeAllOrThrow } from "../shared/cappedRead";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { fixtureByCode, heldFixturesSeason } from "../football/matches/fixtures";
import { isWhole, SEASON_PLAYERS_MOST, type PlayerMatchRecord } from "./matchRecords";
import { eachPlayerPage, seasonRowOf } from "./seasonRebuilds";
import { playerRecords } from "./seasonRecords";
import { addStats, sumStats, type Stats } from "./statTotals";
import { readOnce } from "../shared/readOnce";
import { keepScoutingPlayer, keepScoutingPlayers } from "../scouting/scoutingPlayers";
import { countedNowhere } from "./matchRecordReads";

// Each player's season totals (#373, the playerSeasonStats table): his match records added up, so
// Scouting can sort every player by any stat with one small row a player, where adding up a
// season's records on each read would pass a query's limits by mid-season. A record counts once
// whole (his stats in, or an unused substitute), as the player card prices it. `writeRecords`
// (matchStats.ts) keeps them in step, taking a changed record's old stats away and adding its new
// ones; `rebuild` adds a season's records up afresh, for those written before the table existed.
// Only the Premier League's are kept, each row naming it, so another competition's would stand
// apart from them (S20.42).
// Each write keeps the player's Scouting row's copy of his newest season's in step (#1559).

/** One player's record in a match: its counted stats as held before a write (undefined for a new
 *  one) and as written. */
export type RecordChange = { playerCode: number; fixtureCode: number; before: Stats | undefined; after: Stats };

/** The season a match falls in, by its kickoff. A record is only filed for a match the sync holds
 *  that has kicked off, so one missing either is bad data. */
export async function seasonOfMatch(ctx: QueryCtx, fixtureCode: number, competition = PREMIER_LEAGUE): Promise<number> {
  const fixture = await fixtureByCode(ctx, fixtureCode, competition);
  if (fixture === null) throw new Error(`Match ${fixtureCode} has records but isn't held`);
  return seasonOfFixture(fixture);
}

/** The season a held match with records falls in, by its kickoff; one with none is bad data. */
export function seasonOfFixture({ code, kickoff }: Pick<Doc<"fixtures">, "code" | "kickoff">): number {
  if (kickoff === null) throw new Error(`Match ${code} has records but no kickoff`);
  return seasonStartYear(kickoff);
}

/** What a record adds to his totals: its stats once whole, nothing before. */
export const countedStats = (record: Pick<PlayerMatchRecord, "played" | "arrived" | "workedOut" | "stats">): Stats => (isWhole(record) ? record.stats : {});

/** Each changed record moves its player's totals for its match's season by the difference. A
 *  changed record with stats to take away but no totals row to take them from (one held before the
 *  table existed, until `rebuild` has run) sets that season's from his records afresh instead, as it is
 *  already written. One that counted nothing yet (not whole) has nothing to take away, so its new
 *  stats are added alone, never re-reading his season on each write (#1565). */
export async function moveSeasonTotals(ctx: MutationCtx, changes: readonly RecordChange[]): Promise<void> {
  const seasonOf = readOnce((fixtureCode: number) => seasonOfMatch(ctx, fixtureCode));
  const live = liveReader(ctx);
  for (const { playerCode, fixtureCode, before, after } of changes) {
    const season = await seasonOf(fixtureCode);
    const row = await seasonRowOf(ctx, "playerSeasonStats", season, playerCode);
    if (row === null && before !== undefined && Object.keys(before).length > 0) {
      await rebuildPlayer(ctx, playerCode, season, live);
      continue;
    }
    const stats = addStats(addStats(row?.stats ?? {}, before ?? {}, -1), after);
    if (row !== null) await ctx.db.patch("playerSeasonStats", row._id, { stats });
    else if (Object.keys(stats).length > 0) await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season, playerCode, stats });
  }
  await keepScoutingPlayers(ctx, changes.map(({ playerCode }) => playerCode));
}

/** Every player's Premier League totals for `season`, by his code. One with none held has nothing counted in it:
 *  a row is only made once he has a stat to count. */
export async function seasonTotals(ctx: QueryCtx, season: number): Promise<Map<number, Stats>> {
  const rows = await takeAllOrThrow(
    ctx.db.query("playerSeasonStats").withIndex("by_competition_and_season_and_playerCode", (q) => q.eq("competition", PREMIER_LEAGUE).eq("season", season)),
    SEASON_PLAYERS_MOST,
    `More than ${SEASON_PLAYERS_MOST} players have totals for the ${season} season, so they would be cut short`,
  );
  return new Map(rows.map((row) => [row.playerCode, row.stats]));
}

/** One player's totals for `season`: nothing counted while he has no row. */
export async function playerSeasonTotals(ctx: QueryCtx, season: number, playerCode: number): Promise<Stats> {
  return (await seasonRowOf(ctx, "playerSeasonStats", season, playerCode))?.stats ?? {};
}

/** The newest Premier League season any player has totals in, or null with none held. A season's first row is
 *  made with its first counted record, so until the new season's first match this is the last one:
 *  Scouting shows last season's totals through the summer (#647). A row is kept when a correction
 *  empties it, so a new season whose only counted record is corrected away still counts as begun. */
export async function newestSeasonWithTotals(ctx: QueryCtx): Promise<number | null> {
  const newest = await ctx.db
    .query("playerSeasonStats")
    .withIndex("by_competition_and_season_and_playerCode", (q) => q.eq("competition", PREMIER_LEAGUE))
    .order("desc")
    .first();
  return newest?.season ?? null;
}

/** Sets a page of players' totals for one season, from `cursor` (null for the first), to their
 *  records in it added up afresh, then runs on to the next page until every player is done. The
 *  season is the one the matches held are for, unless an earlier one is asked for by hand. Safe to
 *  run again: it sets, never adds. Started by itself on a deployment holding whole records but no row
 *  (seasonRebuilds.ts), and by hand with its TOTALS_REBUILD_COMMAND. Its last page starts the
 *  same season's points' rebuild, as a deployment missing totals is missing points too, and a record
 *  write that started this one re-priced nobody. */
export const rebuild = internalMutation({
  args: { cursor: v.union(v.string(), v.null()), season: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { cursor, season: asked }) => {
    const held = await heldFixturesSeason(ctx);
    const season = asked ?? held;
    if (season === null) return null;
    const live = liveReader(ctx);
    const rebuildPage = async (playerCodes: number[]) => {
      for (const playerCode of playerCodes) await rebuildPlayer(ctx, playerCode, season, live);
    };
    const lastPage = await eachPlayerPage(ctx, cursor, rebuildPage, internal.stats.seasonStats.rebuild, asked);
    if (!lastPage) return null;
    if (season === held) await ctx.scheduler.runAfter(0, internal.stats.seasonPoints.rebuild, { cursor: null });
    else await ctx.scheduler.runAfter(0, internal.stats.seasonPoints.rebuildPast, { cursor: null, season });
    return null;
  },
});

/** Whether a match is still live, so counted nowhere yet (#2006, livePrints.ts), each read once. */
export type LiveReader = (fixtureCode: number) => Promise<boolean>;

export const liveReader = (ctx: QueryCtx): LiveReader => readOnce((fixtureCode: number) => countedNowhere(ctx, fixtureCode));

/** One player's totals for `season`, set to his records in it added up, a match still live left for
 *  its full time to count. His other seasons are neither read nor moved. */
async function rebuildPlayer(ctx: MutationCtx, playerCode: number, season: number, live: LiveReader): Promise<void> {
  const counted: Stats[] = [];
  for (const record of await playerRecords(ctx, playerCode, season, "totals")) {
    if (!(await live(record.fixtureCode))) counted.push(countedStats(record));
  }
  const stats = sumStats(counted);
  const row = await seasonRowOf(ctx, "playerSeasonStats", season, playerCode);
  if (row !== null) await ctx.db.patch("playerSeasonStats", row._id, { stats });
  else if (Object.keys(stats).length > 0) await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season, playerCode, stats });
  await keepScoutingPlayer(ctx, playerCode);
}
