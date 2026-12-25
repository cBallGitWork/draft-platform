import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { bookingLimitsOf } from "../admin/bookingLimits";
import type { BookingLimit } from "../admin/bookingLimitDefaults";
import { byKickoffOrder, heldFixturesSeason, seasonFixtures } from "../football/matches/fixtures";
import { playsIn } from "../gameweekScorer/heldMatches";
import { SECOND_YELLOWS } from "../scoring/statKeys";
import { EVENT_STATS } from "../stats/matchRecords";
import { statusOf } from "../stats/matchRecordReads";
import { playerRecords } from "../stats/seasonRecords";
import { PREMIER_LEAGUE } from "./competitions";

// A player's bookings this season, read against his competition's booking limits (spec/05 S05.60;
// Craig, 25 Dec 2026, on #2671): the card's "4 bookings, ban at 5 before GW19". Each limit runs to
// his club's Nth league match, never gameweek N, so a postponed match moves it, and ends once that
// match is played. The count and the line are pure; `bookingLinesIn` reads the season once for
// any number of players, each club's cut-offs once and each player's records once.

/** His count and the next limit still to come: its bookings, and the club's league match it runs
 *  to, with that match's gameweek (null while it has none), or null for one that runs all season. */
export const bookingLine = v.object({
  bookings: v.number(),
  banAt: v.number(),
  byClubMatch: v.union(v.number(), v.null()),
  gameweek: v.union(v.number(), v.null()),
});
export type BookingLine = Infer<typeof bookingLine>;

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

/** His line while he is one booking from its limit, the yellow card chip's (S05.60), else null. The
 *  line's limit is the fewest he hasn't reached, so one away from any limit is one away from it. */
export const oneBookingAwayOf = (line: BookingLine | null): BookingLine | null => (line !== null && line.banAt - line.bookings === 1 ? line : null);

/** Whether a man whose season totals hold `yellows` could be one booking from any of `limits`: the
 *  totals count every yellow, so never fewer than his bookings, and a man they rule out needs no
 *  read of his records. */
export const mayBeOneBookingAway = (yellows: number, limits: readonly BookingLimit[]): boolean => limits.some(({ bookings }) => yellows >= bookings - 1);

/** Each player's booking line, as `bookingLinesIn` reads it. */
export type BookingLinesOf = (player: Pick<Doc<"players">, "code" | "clubCode">) => Promise<BookingLine | null>;

/** A club's league matches this season the feed still sends, in kickoff order, any with no date yet last. */
const clubLeagueMatches = (fixtures: readonly Doc<"fixtures">[], clubCode: number): Doc<"fixtures">[] =>
  fixtures.filter((fixture) => fixture.droppedAt === undefined && playsIn(fixture, clubCode)).toSorted(byKickoffOrder);

/** Reads each player's booking line: the season's matches and the Premier League's limits once,
 *  each club's cut-off matches once. Null for a player while no season is held. */
export async function bookingLinesIn(ctx: QueryCtx): Promise<BookingLinesOf> {
  const season = await heldFixturesSeason(ctx);
  if (season === null) return async () => null;
  const fixtures = await seasonFixtures(ctx, season, "a player's bookings would count against the wrong match");
  const held = new Set(fixtures.flatMap((fixture) => (fixture.droppedAt === undefined ? [fixture.code] : [])));
  const limits = await bookingLimitsOf(ctx, PREMIER_LEAGUE);
  const cutOffs = new Map<number, Promise<Map<number, ClubCutOff>>>();
  const cutOffsOf = (clubCode: number) => {
    const known = cutOffs.get(clubCode) ?? clubCutOffs(ctx, clubLeagueMatches(fixtures, clubCode), limits);
    cutOffs.set(clubCode, known);
    return known;
  };
  return async ({ code, clubCode }) => {
    const records = (await playerRecords(ctx, code, season, "bookings")).filter(({ fixtureCode }) => held.has(fixtureCode));
    const clubs = await cutOffsOf(clubCode);
    return bookingLineOf(seasonBookings(records), limits, (clubMatch) => clubs.get(clubMatch));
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
