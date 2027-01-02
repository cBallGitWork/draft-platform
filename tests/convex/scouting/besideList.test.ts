import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Availability } from "../../../convex/shared/playerAvailability";
import { heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import { nextFixturesAt } from "../../../convex/scouting/nextFixturesAt";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PLAYER_RECORDS_MOST } from "../../../convex/stats/matchRecords";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS, seasonStartYear } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA, COVENTRY, PALMER, RICE, SAKA, completeRecord } from "../../support/convex/footballRows.harness";
import { ADMIN, ANN, OUTSIDER, actingAs, type TestConvex } from "../../support/convex/leagues.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { availabilityIs } from "../../support/convex/lineupSquad.harness";
import { holdSeasonTotals, scoutingLeague } from "../../support/convex/scouting.harness";
import { keepEveryScoutingPlayer } from "../../support/convex/playersList.harness";
import { expectRefused } from "../../support/convex/test.harness";

// What stands beside each player in Scouting's list (its approved picture): his club's next matches,
// whether he is out or doubtful, and how far the season has gone.

const HOUR = Date.parse("2026-09-01T12:00:00Z");
const arsenalHostChelsea = (code: number, kickoff: number) => ({ fixtureId: code, gameweek: code, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff });

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await scoutingLeague([SAKA, PALMER, RICE]));
});
const clubs = async (email = ANN) => (await actingAs(t, email)).query(api.scouting.besideList.clubs, { leagueId, hour: HOUR });
const flagged = async (email = ANN) => (await actingAs(t, email)).query(api.scouting.besideList.flagged, { leagueId });

test("someone outside the league is refused both", async () => {
  await expectRefused(clubs(OUTSIDER), refusals.notInLeague);
  await expectRefused(flagged(OUTSIDER), refusals.notInLeague);
});

describe("each club's next matches", () => {
  test("are three from now on, from its own side, and one kicked off within the hour is gone at the minute", async () => {
    const kickoffs = [HOUR - DAY_MS, HOUR + 30 * MINUTE_MS, HOUR + DAY_MS, HOUR + 2 * DAY_MS, HOUR + 3 * DAY_MS, HOUR + 4 * DAY_MS];
    await t.run(async (ctx) => {
      for (const [at, kickoff] of kickoffs.entries()) await ctx.db.insert("fixtures", arsenalHostChelsea(at + 1, kickoff));
    });
    const held = await clubs();
    const gameweeksAt = (code: number, now: number) => nextFixturesAt(held, now).get(code)!.map(({ gameweek, home }) => [gameweek, home]);
    expect(gameweeksAt(ARSENAL.clubId, HOUR)).toEqual([[2, true], [3, true], [4, true]]);
    expect(gameweeksAt(CHELSEA.clubId, HOUR + HOUR_MS)).toEqual([[3, false], [4, false], [5, false]]);
  });

  test("the season is null before its gameweeks are held", async () => {
    expect((await clubs()).season).toBeNull();
  });

  test("the season goes as far as its newest gameweek to have kicked off, live until it is final", async () => {
    await holdGameweeks(t, { next: 1 });
    const startYear = (await t.run(heldGameweeksSeason))!;
    expect((await clubs()).season).toEqual({ startYear, latest: null });
    await t.run((ctx) => ctx.db.insert("gameweekStarts", { season: startYear, gameweek: 1, firstKickoff: HOUR, recordedAt: HOUR, finalAt: HOUR }));
    expect((await clubs()).season).toEqual({ startYear, latest: { gameweek: 1, live: false } });
    await t.run((ctx) => ctx.db.insert("gameweekStarts", { season: startYear, gameweek: 2, firstKickoff: HOUR, recordedAt: HOUR }));
    expect((await clubs()).season).toEqual({ startYear, latest: { gameweek: 2, live: true } });
  });
});

describe("who is out or doubtful", () => {
  test("only they are sent, with why", async () => {
    expect(await flagged()).toEqual([]);
    await availabilityIs(t, SAKA.playerId, "out", "Hamstring");
    expect(await flagged()).toEqual([{ playerId: SAKA.playerId, availability: "out", availabilityReason: "Hamstring", sidelineKind: "injury", noGame: false, oneBookingAway: null }]);
  });

  test("the admin's setting beats the feed's, either way", async () => {
    const setByAdmin = async (code: number, availability: Availability) => (await actingAs(t, ADMIN)).mutation(api.availability.availability.set, { playerId: code, availability });
    await availabilityIs(t, SAKA.playerId, "out", "Hamstring");
    await setByAdmin(SAKA.playerId, "available");
    await setByAdmin(PALMER.playerId, "doubtful");
    expect((await flagged()).map(({ playerId, availability }) => [playerId, availability])).toEqual([[PALMER.playerId, "doubtful"]]);
  });
});

test("S05.60: a man who can play and has a game is sent one booking from a ban, never two away", async () => {
  await t.run(async (ctx) => {
    for (const index of [0, 1, 2, 3]) await ctx.db.insert("fixtures", arsenalHostChelsea(100 + index, HOUR + index * DAY_MS));
    for (const index of [0, 1, 2, 3]) await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, 100 + index, { yellow_cards: 1 }));
    for (const index of [0, 1, 2]) await ctx.db.insert("playerMatchStats", completeRecord(PALMER.playerId, 100 + index, { yellow_cards: 1 }));
    await holdSeasonTotals(ctx, SAKA.playerId, { yellow_cards: 4 });
    await holdSeasonTotals(ctx, PALMER.playerId, { yellow_cards: 3 });
  });
  await keepEveryScoutingPlayer(t);
  expect(await flagged()).toEqual([
    { playerId: SAKA.playerId, availability: "available", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: { bookings: 4, banAt: 5, byClubMatch: 19, gameweek: null } },
  ]);
});

test("S05.60: an injured man with no yellows has no match records read for his flag", async () => {
  await availabilityIs(t, PALMER.playerId, "out", "Knee Injury", "injury");
  // More than a read of his season takes, so reading them would throw.
  await t.run(async (ctx) => {
    for (let index = 0; index <= PLAYER_RECORDS_MOST; index++) await ctx.db.insert("playerMatchStats", completeRecord(PALMER.playerId, 9000 + index, {}));
  });
  await keepEveryScoutingPlayer(t);
  expect(await flagged()).toEqual([{ playerId: PALMER.playerId, availability: "out", availabilityReason: "Knee Injury", sidelineKind: "injury", noGame: false, oneBookingAway: null }]);
});

describe("who has no game", () => {
  const startYear = seasonStartYear(HOUR);
  /** The season's first two gameweeks: Arsenal host Coventry in the first, Chelsea in the second. */
  beforeEach(() =>
    t.run(async (ctx) => {
      for (const number of [1, 2]) await ctx.db.insert("rounds", { competition: PREMIER_LEAGUE, season: startYear, number, deadline: 0 });
      await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: COVENTRY.clubId, kickoff: HOUR + DAY_MS });
      await ctx.db.insert("fixtures", arsenalHostChelsea(2, HOUR + 8 * DAY_MS));
    }),
  );
  const noGame = async () => (await flagged()).flatMap(({ playerId, noGame }) => (noGame ? [playerId] : []));

  test("S05.57 S05.58: a man whose club has no match in the gameweek still to play has no game", async () => {
    expect(await noGame()).toEqual([PALMER.playerId]);
    await t.run((ctx) => ctx.db.insert("gameweekStarts", { season: startYear, gameweek: 1, firstKickoff: HOUR, recordedAt: HOUR, finalAt: HOUR }));
    expect(await noGame()).toEqual([]);
  });

  test("S05.57: out or doubtful beats no game", async () => {
    await availabilityIs(t, PALMER.playerId, "out", "Red Card Suspension", "suspension");
    expect(await flagged()).toEqual([{ playerId: PALMER.playerId, availability: "out", availabilityReason: "Red Card Suspension", sidelineKind: "suspension", noGame: false, oneBookingAway: null }]);
  });

  test("S05.57: a match called off turns its clubs to no game at once", async () => {
    await t.run(async (ctx) => {
      const match = await ctx.db.query("fixtures").withIndex("by_gameweek_and_droppedAt", (q) => q.eq("gameweek", 1)).unique();
      await ctx.db.patch("fixtures", match!._id, { kickoff: null });
    });
    expect((await noGame()).toSorted()).toEqual([SAKA.playerId, RICE.playerId, PALMER.playerId].toSorted());
  });
});
