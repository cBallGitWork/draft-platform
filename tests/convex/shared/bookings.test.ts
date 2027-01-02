import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { firstBookingLimits } from "../../../convex/admin/bookingLimitDefaults";
import { oneBookingAwayOf } from "../../../convex/shared/bookingLine";
import { bookingLineOf, mayBeOneBookingAway, seasonBookings } from "../../../convex/shared/bookings";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { WEEK_MS } from "../../../convex/shared/time";
import { ANN, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, SAKA, completeRecord, insertClubs, insertLockedStatus, insertPlayers } from "../../support/convex/footballRows.harness";

// A player's bookings this season against his competition's limits (spec/05 S05.60; Craig, 25 Dec
// 2026, on #2671): the Premier League's 5 by the club's 19th league match, 10 by its 32nd, 15 all
// season; a two-yellow match left out; a postponed match moving the cut-off.

const LIMITS = firstBookingLimits(PREMIER_LEAGUE);
const notPlayed = (gameweek: number) => () => ({ gameweek, played: false });

describe("S05.60: the count and the next limit", () => {
  test("S05.60: yellows add up, and a match he was sent off in for two yellows adds none", () => {
    expect(seasonBookings([{ stats: { yellow_cards: 1 } }, { stats: { yellow_cards: 1 } }, { stats: { yellow_cards: 2, second_yellow: 1 } }, { stats: {} }])).toBe(2);
  });

  test("S05.60: before the club's 19th match is played, the line names 5 and that match's gameweek", () => {
    expect(bookingLineOf(4, LIMITS, notPlayed(19))).toEqual({ bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 });
  });

  test("S05.60: a limit he has reached gives way to the next", () => {
    expect(bookingLineOf(6, LIMITS, notPlayed(20))).toEqual({ bookings: 6, banAt: 10, byClubMatch: 32, gameweek: 20 });
  });

  test("S05.60: once the cut-off match is played its limit is past; the last runs all season", () => {
    const played = (match: number) => ({ gameweek: match, played: true });
    expect(bookingLineOf(4, LIMITS, played)).toEqual({ bookings: 4, banAt: 15, byClubMatch: null, gameweek: null });
    expect(bookingLineOf(14, LIMITS, played)).toEqual({ bookings: 14, banAt: 15, byClubMatch: null, gameweek: null });
  });

  test("S05.60: no line once every limit is past", () => {
    expect(bookingLineOf(15, LIMITS, notPlayed(1))).toBeNull();
    expect(bookingLineOf(0, [], notPlayed(1))).toBeNull();
  });
});

describe("S05.60: the yellow card chip, one booking from any limit", () => {
  const played = (pastMatch: number) => (match: number) => ({ gameweek: match, played: match <= pastMatch });
  const oneAway = (bookings: number, pastMatch: number) => oneBookingAwayOf(bookingLineOf(bookings, LIMITS, played(pastMatch)));

  test.each([
    [4, 5, 0],
    [9, 10, 0],
    [14, 15, 32],
  ])("S05.60: shows at %i bookings, one from the ban at %i", (bookings, banAt, pastMatch) => {
    expect(oneAway(bookings, pastMatch)?.banAt).toBe(banAt);
  });

  test.each([
    [3, 0],
    [8, 0],
    [13, 32],
  ])("S05.60: never at %i bookings, two away", (bookings, pastMatch) => {
    expect(oneAway(bookings, pastMatch)).toBeNull();
  });

  test("S05.60: never for a limit already past, nor with every limit past", () => {
    expect(oneAway(4, 19)).toBeNull();
    expect(oneAway(15, 0)).toBeNull();
  });

  test("S05.60: his season totals rule a man out only when they leave every limit two or more away", () => {
    expect(mayBeOneBookingAway(3, LIMITS)).toBe(false);
    expect(mayBeOneBookingAway(4, LIMITS)).toBe(true);
    expect(mayBeOneBookingAway(20, LIMITS)).toBe(true);
    expect(mayBeOneBookingAway(4, [])).toBe(false);
  });
});

const START = Date.parse("2026-08-22T14:00:00Z");
/** Arsenal's first 20 league matches, a week apart, the nth in gameweek n, but for gameweek 5's,
 *  postponed and played after gameweek 20's: the club's 19th match is then gameweek 20's. */
const ARSENAL_SEASON = Array.from({ length: 20 }, (_, index) => ({
  fixtureId: 100 + index,
  gameweek: index + 1,
  homeClubId: ARSENAL.clubId,
  awayClubId: CHELSEA.clubId,
  kickoff: index === 4 ? START + 21 * WEEK_MS : START + index * WEEK_MS,
}));
const GAMEWEEK_20 = ARSENAL_SEASON[19];
const NOW = START + 10 * WEEK_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA]);
    for (const each of ARSENAL_SEASON) await ctx.db.insert("fixtures", each);
    const records: Record<string, number>[] = [{ yellow_cards: 1 }, { yellow_cards: 1 }, { yellow_cards: 1, second_yellow: 1 }, { yellow_cards: 1 }, { yellow_cards: 1 }];
    for (const [index, stats] of records.entries())
      await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, ARSENAL_SEASON[index].fixtureId, stats));
  });
});
const bookingsOnCard = async () => (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: SAKA.playerId, now: NOW }))!.bookings;

test("S05.60: his card counts 4, leaves out the two-yellow match, and a postponed match moves the cut-off to GW20", async () => {
  expect(await bookingsOnCard()).toEqual({ bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 20 });
});

test("S05.60: once the club's 19th match is played, his card reads against 10, its 32nd match not yet held", async () => {
  await t.run((ctx) => insertLockedStatus(ctx, GAMEWEEK_20.fixtureId, GAMEWEEK_20.kickoff));
  expect(await bookingsOnCard()).toEqual({ bookings: 4, banAt: 10, byClubMatch: 32, gameweek: null });
});
