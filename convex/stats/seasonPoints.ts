import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { basePoints, cardOpensAt, pointsAtEveryLine, pointsAtEveryPosition } from "../gameweekScorer/cardPoints";
import { findRow } from "../positions/playerPositions";
import { mostStartedPosition, type Start } from "../positions/positions";
import type { Position } from "../positions/positionTables";
import { CLASSIC_SCORING } from "../scoring/classicScoring";
import { scoreMatch } from "../scoring/scoring";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import type { Line } from "../shared/lineNames";
import { siteScoringAt, siteScoringByGameweek } from "../scoring/siteVersions";
import { inTenths } from "../scoring/values";
import { takeAllOrThrow } from "../shared/cappedRead";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { fixtureByCode, heldFixturesSeason } from "../football/matches/fixtures";
import { groupedBy } from "../shared/groupedBy";
import { readOnce } from "../shared/readOnce";
import { matchRecordOf } from "./matchRecordReads";
import { isWhole, SEASON_PLAYERS_MOST, statsIfWhole } from "./matchRecords";
import { eachPlayerPage, seasonRowOf, seasonsKeptBefore } from "./seasonRebuilds";
import { isPlayedThisSeason, playerRecords, seasonRecords, type FixtureReader } from "./seasonRecords";
import { liveReader, seasonOfFixture, type LiveReader } from "./seasonStats";

// Each player's season points on Scouting (#525; spec/19, The players list): the total his card
// shows in the league, whoever held him: each match his card lists this season (seasonRecords.ts)
// at his base points at his main position, under the site's set in force that gameweek, or the
// league's override. Pricing every player's season on each list read would pass a query's limits
// by mid-season, so the site-wide part is kept, a row a player, competition and season (S20.42; the
// Premier League's alone, as no league plays another) summed at every position, set afresh just after a record write or a match's move changes what he counts
// (seasonPointsQueue.ts). A classic league reads him at his line, under classic's own set
// (spec/22 `S22.13`, `S22.19`), summed beside them. Overrides are few, so they go in on each read.
// A past season's rows are priced whole under the set as it stands (`rebuildPast`, S20.40).
// Which of them is last season's, for the draft, Scouting (scouting/shownSeasonPoints.ts) and his card,
// is `lastPricedSeason`'s.

/** The most overrides one league holds across every season: a commissioner corrects a feed's
 *  mistake a handful of times a season, so this is decades of them. More throws, never a silent
 *  cut. Claude's choice, not yet Craig's. */
export const LEAGUE_OVERRIDES_MOST = 1000;

type SetIn = (gameweek: number) => StoredScoringSet;

/** His line in a classic league, null there while he has none; undefined in any other league. */
export type SeasonLine = Line | null | undefined;

/** Where his season points are read: his line in a classic league, which prices him with classic's
 *  own set whatever slot he fills (spec/22 `S22.13`, `S22.19`), or the position his card opens at. */
export type PricedAt = { line: Line } | { position: Position };

/** Where his season points are read with `positions` and `line`, or null with neither ("—"). */
export function pricedAtOf(positions: readonly Position[], line: SeasonLine): PricedAt | null {
  if (line !== undefined) return line === null ? null : { line };
  const position = cardOpensAt(positions);
  return position === null ? null : { position };
}

/** The positions his season points are priced at: his own, or with none the one his starts put
 *  him at most (spec/19, `S19.6`), so only a player no start places reads "—". */
export function pointsPositions(positions: Position[], starts: Start[]): Position[] {
  if (positions.length > 0) return positions;
  const most = mostStartedPosition(starts);
  return most === null ? [] : [most];
}

/** `pointsPositions` for the player `code`, his starts read off his row only when he has no
 *  position: his card, the squad pages and Player of the Season price him as Scouting does (#4144). */
export async function pointsPositionsOf(ctx: QueryCtx, code: number, positions: Position[]): Promise<Position[]> {
  if (positions.length > 0) return positions;
  return pointsPositions(positions, (await findRow(ctx, code))?.starts ?? []);
}

/** A season row's sum at `at`: 0 for none there, and null for a line on a row last set before it
 *  kept lines (schema/matchStats.ts `seasonSums`). */
export function sumAt(row: { points: Record<string, number>; lines?: Record<string, number> }, at: PricedAt): number | null {
  if ("position" in at) return row.points[at.position] ?? 0;
  return row.lines === undefined ? null : (row.lines[at.line] ?? 0);
}

/** His base points in one match at `at`, or null while his whole record hasn't arrived. A line is
 *  priced with classic's own set, never `set`. */
export const matchPointsAt = (record: Doc<"playerMatchStats">, set: StoredScoringSet, at: PricedAt) =>
  "line" in at ? scoreMatch(statsIfWhole(record), CLASSIC_SCORING, at.line).total : basePoints(statsIfWhole(record), set, [at.position])[0].total;

/** Sets these players' rows for the season of the matches held (heldFixturesSeason) afresh from their
 *  records, each match read once: a row while any of his records there is whole, none before. A
 *  match still live is left for its full time to count, as his card leaves it (#4632). Only
 *  that season's row is read, so a match that left the feed or moved comes off at the next refresh,
 *  and last season's rows are left as they were. */
async function refreshSeasonPoints(ctx: MutationCtx, playerCodes: Iterable<number>): Promise<void> {
  const codes = [...new Set(playerCodes)];
  const season = await heldFixturesSeason(ctx);
  if (codes.length === 0 || season === null) return;
  const setIn = await siteScoringByGameweek(ctx);
  const fixtureOf = readOnce((code: number) => fixtureByCode(ctx, code));
  const live = liveReader(ctx);
  for (const playerCode of codes) {
    const inSeason = await notLive(await seasonRecords(ctx, playerCode, season, fixtureOf), live);
    const row = await seasonRowOf(ctx, "playerSeasonPoints", season, playerCode);
    if (!inSeason.some(({ record }) => isWhole(record))) {
      if (row !== null) await ctx.db.delete("playerSeasonPoints", row._id);
      continue;
    }
    await keepRow(ctx, row, { season, playerCode }, inSeason.map(({ record, gameweek }) => ({ stats: statsIfWhole(record), set: setIn(gameweek) })));
  }
}

/** `records` less those of a match still live. */
async function notLive<Each extends { record: Doc<"playerMatchStats"> }>(records: Each[], live: LiveReader): Promise<Each[]> {
  const each = await Promise.all(records.map(async (one) => ((await live(one.record.fixtureCode)) ? [] : [one])));
  return each.flat();
}

/** His season's points row set to these matches' sums, each at every position under its own set, and
 *  at every line under classic's. */
async function keepRow(
  ctx: MutationCtx,
  row: Doc<"playerSeasonPoints"> | null,
  { season, playerCode }: { season: number; playerCode: number },
  matches: { stats: Record<string, number> | null; set: StoredScoringSet }[],
): Promise<void> {
  const kept = { competition: PREMIER_LEAGUE, season, playerCode, points: pointsAtEveryPosition(matches), lines: pointsAtEveryLine(matches.map(({ stats }) => stats)) };
  if (row === null) await ctx.db.insert("playerSeasonPoints", kept);
  else await ctx.db.replace("playerSeasonPoints", row._id, kept);
}

/** One player's row for a past season set afresh under `set`, whichever gameweek each match was in:
 *  every match he played there counts, though the feed has dropped them all, which `seasonRecords`
 *  leaves out. One named that season who never played is on 0, and one with no record in it has no row. */
async function pricePast(ctx: MutationCtx, season: number, playerCode: number, set: StoredScoringSet): Promise<void> {
  const records = await playerRecords(ctx, playerCode, season, "points");
  const row = await seasonRowOf(ctx, "playerSeasonPoints", season, playerCode);
  if (records.length > 0) {
    const played = records.filter((record) => record.played !== false);
    await keepRow(ctx, row, { season, playerCode }, played.map((record) => ({ stats: statsIfWhole(record), set })));
  } else if (row !== null) await ctx.db.delete("playerSeasonPoints", row._id);
}

/** Last season, by the year it starts: the newest with Premier League points before the season of the
 *  matches held, whose own rows are this season's, or before `before` where given (a finished
 *  league's card, #4636); null while none is. */
export async function lastPricedSeason(ctx: QueryCtx, before?: number): Promise<number | null> {
  const until = before ?? (await heldFixturesSeason(ctx));
  const newest = await ctx.db
    .query("playerSeasonPoints")
    .withIndex("by_competition_and_season_and_playerCode", (q) => q.eq("competition", PREMIER_LEAGUE).lt("season", until ?? Infinity))
    .order("desc")
    .first();
  return newest?.season ?? null;
}

/** Whether any player has Premier League points in `season`: from its first priced match on. */
export async function seasonPriced(ctx: QueryCtx, season: number): Promise<boolean> {
  return (await seasonRows(ctx, season).first()) !== null;
}

/** A player's season points, by his code, his positions now and, in a classic league, his line now
 *  (positions/playerLines.ts `cardLinesIn`), which then prices him in their place. */
export type SeasonPointsOf = (playerCode: number, positions: readonly Position[], line: SeasonLine) => number | null;

/** Each player's season points in the league: a reader taking his code, his positions now and his
 *  line, which gives the sum of his card's matches this season at `pricedAtOf`, overrides in, to
 *  tenths as the table keeps them, or null ("—") while none of his matches is priced or
 *  overridden. `only` reads just those players' rows; without it, every player's, as the list
 *  needs. The league's overrides are read whole either way: a handful a season. A squad's reads
 *  go through squadSeasonPoints.ts, which keeps a finished league on its own season. */
export async function seasonPointsIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  only?: readonly number[],
): Promise<SeasonPointsOf> {
  const season = await heldFixturesSeason(ctx);
  if (season === null) return () => null;
  const sums = await sumsIn(ctx, season, only);
  const overrides = await overridesIn(ctx, leagueId, season, only);
  return (playerCode, positions, line) => {
    const at = pricedAtOf(positions, line);
    const his = overrides.get(playerCode) ?? [];
    const row = sums.get(playerCode);
    if (at === null || (row === undefined && his.length === 0)) return null;
    const base = row === undefined ? 0 : sumAt(row, at);
    if (base === null) return null;
    return inTenths(his.reduce((total, { points, pricedAt }) => total + points - (pricedAt(at) ?? 0), base));
  };
}

/** Every player's Premier League points row for `season`. */
const seasonRows = (ctx: QueryCtx, season: number) =>
  ctx.db.query("playerSeasonPoints").withIndex("by_competition_and_season_and_playerCode", (q) => q.eq("competition", PREMIER_LEAGUE).eq("season", season));

/** The season's rows, by player: every player's, or only these. */
export async function sumsIn(ctx: QueryCtx, season: number, only?: readonly number[]): Promise<Map<number, Doc<"playerSeasonPoints">>> {
  const rows =
    only === undefined
      ? await takeAllOrThrow(
          seasonRows(ctx, season),
          SEASON_PLAYERS_MOST,
          `More than ${SEASON_PLAYERS_MOST} players have season points for the ${season} season, so they would be cut short`,
        )
      : (await Promise.all(only.map((code) => seasonRowOf(ctx, "playerSeasonPoints", season, code)))).filter((row) => row !== null);
  return new Map(rows.map((row) => [row.playerCode, row]));
}

/** One override this season: its points, and what his record there gives at a position or line. */
type HeldOverride = { points: number; pricedAt: (at: PricedAt) => number | null };

/** The league's overrides of matches his card lists this season (seasonRecords.ts's rules: a match
 *  the feed still sends, with a gameweek, that he played in), by player. */
async function overridesIn(ctx: QueryCtx, leagueId: Id<"leagues">, season: number, only: readonly number[] | undefined): Promise<Map<number, HeldOverride[]>> {
  const rows = await leagueOverrides(ctx, leagueId, only);
  if (rows.length === 0) return new Map();
  const setIn = await siteScoringByGameweek(ctx);
  const fixtureOf = readOnce((code: number) => fixtureByCode(ctx, code));
  const live = liveReader(ctx);
  const counted = (await Promise.all(rows.map((row) => heldOverride(ctx, row, season, setIn, fixtureOf, live)))).filter((each) => each !== null);
  return groupedBy(counted, ({ playerCode }) => playerCode);
}

/** The league's overrides of every season, read whole: every player's, or only these. */
export async function leagueOverrides(ctx: QueryCtx, leagueId: Id<"leagues">, only: readonly number[] | undefined): Promise<Doc<"pointsOverrides">[]> {
  const held = await takeAllOrThrow(
    ctx.db.query("pointsOverrides").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId)),
    LEAGUE_OVERRIDES_MOST,
    `League ${leagueId} holds more than ${LEAGUE_OVERRIDES_MOST} overrides, so season points would be cut short`,
  );
  if (only === undefined) return held;
  const wanted = new Set(only);
  return held.filter((row) => wanted.has(row.playerCode));
}

/** The override as it counts this season, or null for a match his card doesn't list this season or
 *  one still live, which no season total counts until full time (#4632). */
async function heldOverride(ctx: QueryCtx, override: Doc<"pointsOverrides">, season: number, setIn: SetIn, fixtureOf: FixtureReader, live: LiveReader) {
  const { fixtureCode, playerCode, points } = override;
  const fixture = await fixtureOf(fixtureCode);
  if (fixture === null || !isPlayedThisSeason(fixture) || seasonOfFixture(fixture) !== season || (await live(fixtureCode))) return null;
  const record = await matchRecordOf(ctx, fixtureCode, playerCode);
  if (record === null || record.played === false) return null;
  const set = setIn(fixture.gameweek);
  return { playerCode, points, pricedAt: (at: PricedAt) => matchPointsAt(record, set, at) };
}

/** Sets these players' rows afresh, PLAYERS_PAGE at most: queued by seasonPointsQueue.ts. */
export const refresh = internalMutation({
  args: { playerCodes: v.array(v.number()) },
  returns: v.null(),
  handler: async (ctx, { playerCodes }) => {
    await refreshSeasonPoints(ctx, playerCodes);
    return null;
  },
});

/** Sets a page of players' rows, from `cursor` (null for the first), afresh from their records,
 *  then runs on to the next page until every player is done. Safe to run again: it sets, never
 *  adds. Started by itself on a deployment holding records but no row, after a season totals
 *  rebuild (seasonRebuilds.ts) and after a scoring fix (scoring/siteScoring.ts, S14.39), and by hand
 *  with its POINTS_REBUILD_COMMAND. */
export const rebuild = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { cursor }) => {
    await eachPlayerPage(ctx, cursor, (playerCodes) => refreshSeasonPoints(ctx, playerCodes), internal.stats.seasonPoints.rebuild);
    return null;
  },
});

/** Sets a page of players' rows for a past season (S20.40), as `rebuild` does this season's, but under
 *  the site's set in force as the page runs, so past points go by today's scoring. Started at the end
 *  of that season's totals rebuild, when the season is over (football/matches/afterFootballSync.ts
 *  `afterSeasonMoved`), and for each past season held by `rebuildEveryPast`. */
export const rebuildPast = internalMutation({
  args: { cursor: v.union(v.string(), v.null()), season: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { cursor, season }) => {
    const held = await heldFixturesSeason(ctx);
    if (season === undefined || (held !== null && season >= held)) throw new Error(`${season ?? "No season"} isn't a past season, so its points aren't priced as one`);
    const set = await siteScoringAt(ctx, Date.now());
    const pricePage = async (playerCodes: number[]) => {
      for (const playerCode of playerCodes) await pricePast(ctx, season, playerCode, set);
    };
    await eachPlayerPage(ctx, cursor, pricePage, internal.stats.seasonPoints.rebuildPast, season);
    return null;
  },
});

/** Every past season held priced again, each in its own jobs: a version of the site's scoring has
 *  taken effect (scoring/patchKickoffs.ts `repriceAt`). */
export const rebuildEveryPast = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const held = await heldFixturesSeason(ctx);
    // Between seasons none is held, so every season kept is a past one.
    for (const season of await seasonsKeptBefore(ctx, held ?? Infinity)) await ctx.scheduler.runAfter(0, internal.stats.seasonPoints.rebuildPast, { cursor: null, season });
    return null;
  },
});
