import { beforeEach, expect, test } from "vitest";
import type { MutationCtx } from "../../../convex/_generated/server";
import { oneBookingAwayIn } from "../../../convex/shared/bookings";
import { PLAYER_RECORDS_MOST } from "../../../convex/stats/matchRecords";
import { WEEK_MS } from "../../../convex/shared/time";
import { freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, PALMER, RICE, SAKA, TESTS_SEASON, completeRecord, insertClubs, insertLockedStatus, insertPlayers } from "../../support/convex/footballRows.harness";
import { holdSeasonTotals } from "../../support/convex/scouting.harness";

// The yellow card chip's read (spec/05 S05.60, #4410): a man's match records are opened only while
// his season totals leave him in reach of a limit still running, one yellow more while his club's
// match may be on, as the totals wait for full time. A man whose records are read past
// PLAYER_RECORDS_MOST throws, so each test below that holds that many proves none were read.

const START = Date.parse("2026-08-22T14:00:00Z");
/** Arsenal host Chelsea in each of the first 20 gameweeks, a week apart. */
const SEASON = Array.from({ length: 20 }, (_, index) => ({ code: 100 + index, gameweek: index + 1, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff: START + index * WEEK_MS }));

let t: TestConvex;
beforeEach(async () => {
  ({ t } = await freshLeague());
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, PALMER, RICE]);
    for (const each of SEASON) await ctx.db.insert("fixtures", each);
  });
});

/** More records than a read of his season takes: reading them throws. */
const tooManyToRead = async (ctx: MutationCtx, playerCode: number) => {
  for (let index = 0; index <= PLAYER_RECORDS_MOST; index++) await ctx.db.insert("playerMatchStats", completeRecord(playerCode, 9000 + index, {}));
};
/** A yellow in each of the season's first `count` matches, held in his totals too. */
const yellowsIn = async (ctx: MutationCtx, playerCode: number, count: number) => {
  for (const { code } of SEASON.slice(0, count)) await ctx.db.insert("playerMatchStats", completeRecord(playerCode, code, { yellow_cards: 1 }));
  await holdSeasonTotals(ctx, playerCode, { yellow_cards: count }, TESTS_SEASON);
};

test("S05.60: past the club's 19th match, a man on 4 and one on none have no records read, and a man on 9 still gets his chip", async () => {
  const chips = await t.run(async (ctx) => {
    for (const { code, kickoff } of SEASON.slice(0, 19)) await insertLockedStatus(ctx, code, kickoff);
    await holdSeasonTotals(ctx, SAKA.code, { yellow_cards: 4 }, TESTS_SEASON);
    await tooManyToRead(ctx, SAKA.code);
    await tooManyToRead(ctx, RICE.code);
    await yellowsIn(ctx, PALMER.code, 9);
    const oneBookingAwayOf = await oneBookingAwayIn(ctx);
    return Promise.all([SAKA, RICE, PALMER].map((player) => oneBookingAwayOf(player)));
  });
  expect(chips).toEqual([null, null, { bookings: 9, banAt: 10, byClubMatch: 32, gameweek: null }]);
});

test("S05.60: with no match on, men on one yellow and on three have no records read for the chip", async () => {
  const chips = await t.run(async (ctx) => {
    await holdSeasonTotals(ctx, SAKA.code, { yellow_cards: 1 }, TESTS_SEASON);
    await holdSeasonTotals(ctx, RICE.code, { yellow_cards: 3 }, TESTS_SEASON);
    await tooManyToRead(ctx, SAKA.code);
    await tooManyToRead(ctx, RICE.code);
    const oneBookingAwayOf = await oneBookingAwayIn(ctx);
    return Promise.all([SAKA, RICE].map((player) => oneBookingAwayOf(player)));
  });
  expect(chips).toEqual([null, null]);
});

test("S05.60: with no gameweek start held, a man on 3 booked in his club's 4th match, still live, gets his chip before full time", async () => {
  const chip = await t.run(async (ctx) => {
    await yellowsIn(ctx, SAKA.code, 3);
    for (const { code, kickoff } of SEASON.slice(0, 3)) await insertLockedStatus(ctx, code, kickoff);
    const live = SEASON[3];
    await ctx.db.insert("liveMatchPrints", { fixtureCode: live.code, prints: [], readAt: live.kickoff });
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.code, live.code, { yellow_cards: 1 }, { arrived: false }));
    return (await oneBookingAwayIn(ctx))(SAKA);
  });
  expect(chip).toEqual({ bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 });
});

test("S05.60: a gameweek's start held with no live read of its match leaves a man on 3 with no records read", async () => {
  const chip = await t.run(async (ctx) => {
    await holdSeasonTotals(ctx, SAKA.code, { yellow_cards: 3 }, TESTS_SEASON);
    await tooManyToRead(ctx, SAKA.code);
    const next = SEASON[0];
    await ctx.db.insert("gameweekStarts", { season: TESTS_SEASON, gameweek: next.gameweek, firstKickoff: next.kickoff, recordedAt: next.kickoff });
    return (await oneBookingAwayIn(ctx))(SAKA);
  });
  expect(chip).toBeNull();
});
