import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { saveGameweeksInHour } from "../../../convex/gameweeks/saveGameweek";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { clockHourOf } from "../../../convex/home/homeAt";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { clubsById } from "../../../convex/football/clubs/players";
import { api } from "../../../convex/_generated/api";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { squadSchedule } from "../../../convex/squads/squadSchedule";
import { teamSquadAt } from "../../../convex/squads/teamSquadAt";
import { ANN, actingAs, type TestConvex, freshLeague } from "../../support/convex/leagues.harness";
import { holdGameweeks, KICKS_OFF_IN } from "../../support/convex/leagueRules.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";

// The Squad tab's Schedule view (#1006): his club's matches in the next six gameweeks, from the one
// a lineup is being set for; a blank week has none, a double two, and the gameweeks are those the
// league plays, so they stop at 38 or at its last (Craig, 6 Nov 2026; #1561).

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN] }));
  await t.run((ctx) => insertClubs(ctx, [ARSENAL, CHELSEA]));
});

/** Holds a season whose gameweek `next` is the one being set, with Arsenal's matches in it: one at
 *  home to Chelsea in `next`, none in the week after, two in the week after that. */
async function holdSeason(next: number) {
  await holdGameweeks(t, { next });
  const kickoffOf = (gameweek: number, days = 0) => Date.now() + KICKS_OFF_IN + (gameweek - next) * WEEK_MS + days * DAY_MS;
  const match = (code: number, gameweek: number, homeClubId: number, awayClubId: number, days = 0) => ({ fixtureId: code, gameweek, homeClubId, awayClubId, kickoff: kickoffOf(gameweek, days) });
  await t.run(async (ctx) => {
    for (const each of [match(101, next, ARSENAL.clubId, CHELSEA.clubId), match(102, next + 2, CHELSEA.clubId, ARSENAL.clubId, 3), match(103, next + 2, ARSENAL.clubId, CHELSEA.clubId)]) {
      if (each.gameweek <= 38) await ctx.db.insert("fixtures", each);
    }
  });
}

/** The schedule, its map as entries: a test run returns only Convex values. */
const scheduleOf = async () => {
  const { gameweeks, byClub } = await t.run(async (ctx) => {
    const saves = await saveGameweeksInHour(ctx, leagueId, clockHourOf(Date.now()));
    const schedule = await squadSchedule(ctx, leagueId, saves, new Set([ARSENAL.clubId, CHELSEA.clubId]), clubsById(ctx));
    return { gameweeks: schedule.gameweeks, byClub: [...schedule.byClub] };
  });
  return { gameweeks, byClub: new Map(byClub) };
};

describe("the schedule", () => {
  test("holds the next six gameweeks, from the one being set, and each club's matches in them, a double week's in kickoff order", async () => {
    await holdSeason(10);
    const { gameweeks, byClub } = await scheduleOf();
    expect(gameweeks).toEqual([10, 11, 12, 13, 14, 15]);
    expect(byClub.get(ARSENAL.clubId)!.map(({ gameweek, opponent, home }) => [gameweek, opponent.shortName, home])).toEqual([
      [10, "CHE", true],
      [12, "CHE", true],
      [12, "CHE", false],
    ]);
    expect(byClub.get(CHELSEA.clubId)!.map(({ gameweek, home }) => [gameweek, home])).toEqual([
      [10, false],
      [12, false],
      [12, true],
    ]);
  });

  test("stops at gameweek 38 near the season's end", async () => {
    await holdSeason(35);
    expect((await scheduleOf()).gameweeks).toEqual([35, 36, 37, 38]);
  });

  test("holds only the gameweeks the league plays: one it unticked is skipped, and they stop at its last (#1561)", async () => {
    await holdSeason(10);
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: [11] }));
    const { gameweeks, byClub } = await scheduleOf();
    expect(gameweeks).toEqual([10, 12, 13, 14, 15, 16]);
    expect(byClub.get(ARSENAL.clubId)!.map(({ gameweek }) => gameweek)).toEqual([10, 12, 12]);

    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: seasonGameweeks(PL_GAMEWEEKS).filter((gameweek) => gameweek > 12) }));
    expect((await scheduleOf()).gameweeks).toEqual([10, 11, 12]);
  });

  test("holds no gameweeks once every gameweek has begun", async () => {
    await holdGameweeks(t, { next: 40 });
    expect(await scheduleOf()).toEqual({ gameweeks: [], byClub: new Map() });
  });
});

// My team's read takes the hour and teamSquadAt.ts keeps the minute's six (#2008).
describe("through an hour holding the deadline", () => {
  test("S05.25 moves on to the six gameweeks from the next at the deadline's minute", async () => {
    const deadline = Date.now() + KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS;
    await holdSeason(10);
    await t.run(async (ctx) => {
      await insertPlayers(ctx, [{ playerId: 1001, name: "Saka", fullName: "Saka in full", clubId: ARSENAL.clubId, positions: ["W"] }]);
      await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId: 1001 });
    });
    const hour = clockHourOf(deadline);
    const held = await (await actingAs(t, ANN)).query(api.squads.teamSquad.ofMyTeam, { leagueId, hour });
    expect(deadline).toBeGreaterThan(hour);
    expect(held.scheduleFrom).toEqual([
      { from: hour, gameweek: 10, noGame: [] },
      { from: deadline, gameweek: 11, noGame: [1001] },
    ]);
    /** The minute's gameweeks, and Saka's matches in them. */
    const at = (now: number) => {
      const { scheduleGameweeks, players } = teamSquadAt(held, now)!;
      return { scheduleGameweeks, sakas: players[0].schedule.map(({ gameweek }) => gameweek) };
    };
    expect(at(deadline - MINUTE_MS)).toEqual({ scheduleGameweeks: [10, 11, 12, 13, 14, 15], sakas: [10, 12, 12] });
    expect(at(deadline)).toEqual({ scheduleGameweeks: [11, 12, 13, 14, 15, 16], sakas: [12, 12] });
  });

  test("S12.34 drops a match from his next fixtures at its kickoff inside the hour", async () => {
    await holdSeason(10);
    const hour = clockHourOf(Date.now() + KICKS_OFF_IN) + HOUR_MS;
    const kickoff = hour + 30 * MINUTE_MS;
    await t.run(async (ctx) => {
      await ctx.db.insert("fixtures", { fixtureId: 104, gameweek: 10, homeClubId: CHELSEA.clubId, awayClubId: ARSENAL.clubId, kickoff });
      await insertPlayers(ctx, [{ playerId: 1001, name: "Saka", fullName: "Saka in full", clubId: ARSENAL.clubId, positions: ["W"] }]);
      await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId: 1001 });
    });
    const held = await (await actingAs(t, ANN)).query(api.squads.teamSquad.ofMyTeam, { leagueId, hour });
    /** Saka's next fixtures at the minute, by kickoff, the opponent and whether at home. */
    const nextAt = (now: number) => teamSquadAt(held, now)!.players[0].nextFixtures.map(({ kickoff: at, opponent, home }) => [at === kickoff, opponent.shortName, home]);
    expect(nextAt(kickoff - MINUTE_MS)).toEqual([
      [true, "CHE", false],
      [false, "CHE", true],
      [false, "CHE", false],
    ]);
    expect(nextAt(kickoff)).toEqual([
      [false, "CHE", true],
      [false, "CHE", false],
    ]);
  });
});
