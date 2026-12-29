import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { bookingLimitsOf } from "../admin/bookingLimits";
import type { BookingLimit } from "../admin/bookingLimitDefaults";
import { byKickoffOrder, heldFixturesSeason, playsIn, seasonFixtures } from "../football/matches/fixtures";
import { SECOND_YELLOWS } from "../scoring/statKeys";
import { EVENT_STATS } from "../stats/matchRecords";
import { statusOf } from "../stats/matchRecordReads";
import { playerRecords } from "../stats/seasonRecords";
import { playerSeasonTotals } from "../stats/seasonStats";
import { startRowsOf } from "../gameweeks/gameweekStarts";
import { oneBookingAwayOf, type BookingLine } from "./bookingLine";
import { PREMIER_LEAGUE } from "./competitions";
import { clubsPlayingNext, type ChipReads } from "./playerAvailability";
import { readOnce } from "./readOnce";

// A player's bookings this season, read against his competition's booking limits (spec/05 S05.60;
// Craig, 25 Dec 2026, on #2671): the card's "4 bookings, ban at 5 before GW19". Each limit runs to
// his club's Nth league match, never gameweek N, so a postponed match moves it, and ends once that
// match is played. The count and the line are pure; `bookingLinesIn` reads the season once for
// any number of players, each club's cut-offs once and each player's records once.

/** His club's Nth league match, as far as the limits need it: its gameweek, and whether it's played. */
type ClubCutOff = { gameweek: number | null; played: boolean };

/** His bookings in these records. A match he was sent off in for two yellows adds none, as the
 *  league counts it (S05.60). */
export function seasonBookings(records: readonly Pick<Doc<"playerMatchStats">, "stats">[]): number {
  return records.reduce((sum, { stats }) => ((stats[SECOND_YELLOWS] ?? 0) > 0 ? sum : sum + (stats[EVENT_STATS.yellowCards] ?? 0)), 0);
}

/** The line for `bookings` against `limits`, from fewest bookings: the first he hasn't reached whose
 *  cut-off match isn't played yet. Null once every limit is past. `cutOffOf` gives his club's Nth
 *  league match, or undefined while the club has fewer held. */
export function bookingLineOf(bookings: number, limits: readonly BookingLimit[], cutOffOf: (clubMatch: number) => ClubCutOff | undefined): BookingLine | null {
  for (const { bookings: banAt, byClubMatch } of limits) {
    if (bookings >= banAt) continue;
    if (byClubMatch === undefined) return { bookings, banAt, byClubMatch: null, gameweek: null };
    const cutOff = cutOffOf(byClubMatch);
    if (cutOff?.played === true) continue;
    return { bookings, banAt, byClubMatch, gameweek: cutOff?.gameweek ?? null };
  }
  return null;
}

/** Whether a man whose season totals hold `yellows` could be one booking from any of `limits`: the
 *  totals count every yellow, so never fewer than his bookings, and a man they rule out needs no
 *  read of his records. */
export const mayBeOneBookingAway = (yellows: number, limits: readonly BookingLimit[]): boolean => limits.some(({ bookings }) => yellows >= bookings - 1);

/** Each player's booking line, as `bookingLinesIn` reads it. */
export type BookingLinesOf = (player: Pick<Doc<"players">, "code" | "clubCode">) => Promise<BookingLine | null>;

/** Each player's line while he is one booking from a ban, his yellow card chip's (S05.60), else
 *  null, as `oneBookingAwayIn` reads it. `yellows` are his season totals' yellow cards, for a read
 *  that holds them already; read otherwise. */
export type OneBookingAwayOf = (player: Pick<Doc<"players">, "code" | "clubCode">, yellows?: number) => Promise<BookingLine | null>;

/** What a read's status chips need besides each man's own flag (playerAvailability.ts `chipFlagOf`),
 *  read once for all of them: the clubs playing in the gameweek still to play and each man's line. */
export async function chipReadsNow(ctx: QueryCtx): Promise<ChipReads> {
  return { clubsPlaying: await clubsPlayingNext(ctx), oneBookingAwayOf: await oneBookingAwayIn(ctx) };
}

/** A club's league matches this season the feed still sends, in kickoff order, any with no date yet last. */
const clubLeagueMatches = (fixtures: readonly Doc<"fixtures">[], clubCode: number): Doc<"fixtures">[] =>
  fixtures.filter((fixture) => fixture.droppedAt === undefined && playsIn(fixture, clubCode)).toSorted(byKickoffOrder);

/** What every line is read from, once: the season's matches, the Premier League's limits and each
 *  club's cut-off matches, and each player's line from his records. Null while no season is held. */
async function seasonBookingReads(ctx: QueryCtx) {
  const season = await heldFixturesSeason(ctx);
  if (season === null) return null;
  const fixtures = await seasonFixtures(ctx, season, "a player's bookings would count against the wrong match");
  const held = new Set(fixtures.flatMap((fixture) => (fixture.droppedAt === undefined ? [fixture.code] : [])));
  const limits = await bookingLimitsOf(ctx, PREMIER_LEAGUE);
  const cutOffsOf = readOnce((clubCode: number) => clubCutOffs(ctx, clubLeagueMatches(fixtures, clubCode), limits));
  const lineOf: BookingLinesOf = async ({ code, clubCode }) => {
    const records = (await playerRecords(ctx, code, season, "bookings")).filter(({ fixtureCode }) => held.has(fixtureCode));
    const clubs = await cutOffsOf(clubCode);
    return bookingLineOf(seasonBookings(records), limits, (clubMatch) => clubs.get(clubMatch));
  };
  return { season, fixtures, limits, cutOffsOf, lineOf };
}

/** Reads each player's booking line: the season's matches and the Premier League's limits once,
 *  each club's cut-off matches once. Null for a player while no season is held. */
export async function bookingLinesIn(ctx: QueryCtx): Promise<BookingLinesOf> {
  return (await seasonBookingReads(ctx))?.lineOf ?? (async () => null);
}

/** Reads each player's line one booking from a ban as `bookingLinesIn` does, but opens his match
 *  records only while his season totals leave him in reach of a limit still running (#4410): a
 *  limit whose cut-off match is played is past. The totals count every yellow, so never fewer than
 *  his bookings, but move only at full time, so a man whose club may have a match on is allowed one
 *  yellow more, and a live booking shows at once. */
export async function oneBookingAwayIn(ctx: QueryCtx): Promise<OneBookingAwayOf> {
  const reads = await seasonBookingReads(ctx);
  if (reads === null) return async () => null;
  const { season, fixtures, limits, cutOffsOf, lineOf } = reads;
  const mayBeOn = await mayBeOnIn(ctx, season);
  const hasMatchOn = readOnce(async (clubCode: number) => {
    for (const match of clubLeagueMatches(fixtures, clubCode).filter(mayBeOn)) if ((await statusOf(ctx, match.code)) === null) return true;
    return false;
  });
  return async (player, yellows) => {
    const cutOffs = await cutOffsOf(player.clubCode);
    const running = limits.filter(({ byClubMatch }) => byClubMatch === undefined || cutOffs.get(byClubMatch)?.played !== true);
    const counted = yellows ?? (await playerSeasonTotals(ctx, season, player.code))[EVENT_STATS.yellowCards] ?? 0;
    const inReach = mayBeOneBookingAway(counted, running) || (mayBeOneBookingAway(counted + 1, running) && (await hasMatchOn(player.clubCode)));
    return inReach ? oneBookingAwayOf(await lineOf(player)) : null;
  };
}

/** Whether a match may have kicked off, by its gameweek's start: its gameweek has begun and isn't
 *  final, or went final before the match's kickoff, as a postponed match moved into it does
 *  (S05.54). Such a match is on until a read finds it at full time. */
async function mayBeOnIn(ctx: QueryCtx, season: number): Promise<(match: Doc<"fixtures">) => boolean> {
  const starts = new Map((await startRowsOf(ctx, season)).map((row) => [row.gameweek, row]));
  return ({ gameweek, kickoff }) => {
    const start = gameweek === null ? undefined : starts.get(gameweek);
    return start !== undefined && kickoff !== null && (start.finalAt === undefined || kickoff > start.finalAt);
  };
}

/** The club's cut-off matches for `limits`, by their place in its season: a match read at full time
 *  is played. */
async function clubCutOffs(ctx: QueryCtx, matches: readonly Doc<"fixtures">[], limits: readonly BookingLimit[]): Promise<Map<number, ClubCutOff>> {
  const cutOffs = new Map<number, ClubCutOff>();
  for (const { byClubMatch } of limits) {
    const match = byClubMatch === undefined ? undefined : matches[byClubMatch - 1];
    if (byClubMatch === undefined || match === undefined) continue;
    cutOffs.set(byClubMatch, { gameweek: match.gameweek, played: (await statusOf(ctx, match.code)) !== null });
  }
  return cutOffs;
}
