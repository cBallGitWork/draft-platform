import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Availability } from "../../../convex/shared/playerAvailability";
import { heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import { nextFixturesAt } from "../../../convex/scouting/nextFixturesAt";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA, PALMER, RICE, SAKA } from "../../support/convex/footballRows.harness";
import { ADMIN, ANN, OUTSIDER, actingAs, type TestConvex } from "../../support/convex/leagues.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { availabilityIs } from "../../support/convex/lineupSquad.harness";
import { scoutingLeague } from "../../support/convex/scouting.harness";
import { expectRefused } from "../../support/convex/test.harness";

// What stands beside each player in Scouting's list (its approved picture): his club's next matches,
// whether he is out or doubtful, and how far the season has gone.

const HOUR = Date.parse("2026-09-01T12:00:00Z");
const arsenalHostChelsea = (code: number, kickoff: number) => ({ code, gameweek: code, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff });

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
    expect(gameweeksAt(ARSENAL.code, HOUR)).toEqual([[2, true], [3, true], [4, true]]);
    expect(gameweeksAt(CHELSEA.code, HOUR + HOUR_MS)).toEqual([[3, false], [4, false], [5, false]]);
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
    await availabilityIs(t, SAKA.code, "out", "Hamstring");
    expect(await flagged()).toEqual([{ playerCode: SAKA.code, availability: "out", availabilityReason: "Hamstring" }]);
  });

  test("the admin's setting beats the feed's, either way", async () => {
    const setByAdmin = async (code: number, availability: Availability) => (await actingAs(t, ADMIN)).mutation(api.availability.availability.set, { code, availability });
    await availabilityIs(t, SAKA.code, "out", "Hamstring");
    await setByAdmin(SAKA.code, "available");
    await setByAdmin(PALMER.code, "doubtful");
    expect((await flagged()).map(({ playerCode, availability }) => [playerCode, availability])).toEqual([[PALMER.code, "doubtful"]]);
  });
});
