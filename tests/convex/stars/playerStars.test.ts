import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DEFAULT_ROLES } from "../../../convex/lineup/roles";
import { SCOUT_TRIP_MS } from "../../../convex/scouting/scouts";
import { JULY, seasonStartYear } from "../../../convex/shared/time";
import { starsLookup, starsLookupErrors, starsLookupIn } from "../../../convex/stars/playerStars";
import { NO_DATA, UNSURE, type Stars } from "../../../convex/shared/starsShape";
import { COMMISSIONER, actingAs, freshLeague, type TestConvex, ANN, BOB } from "../../support/convex/leagues.harness";
import { ARSENAL, insertPlayers, insertRound, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { bestFirst } from "../../../src/shared/suits";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { elapse } from "../../support/convex/test.harness";
import { BLANK, NEWCOMER, SCORER, STEADY, UNUSED, holdStarsPlayers, refreshEveryone } from "../../support/convex/stars.harness";

// Players' stars as a screen reads them (#11, playerStars.ts): one player's at a time; and,
// now scouts exist, only for the manager's own squad, those his team held this season, and those
// his scouts reported on this season (spec/19, Role stars; #375).

/** Up front and nowhere else (spec/06 `S06.18`). */
const STRIKER_ROLES = DEFAULT_ROLES.ST.map(({ key }) => ({ area: "attack", role: key }));
const everyStrikerRole = (stars: Stars) => STRIKER_ROLES.map((role) => ({ ...role, stars }));

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN, BOB] }));
  fakeClaude();
  await holdStarsPlayers(t);
  await refreshEveryone(t);
  await holdSeason(seasonStartYear(Date.now()));
});

/** Holds a gameweek of the season starting in `season`: the newest held is the server's season. */
const holdSeason = (season: number) =>
  t.run((ctx) => insertRound(ctx, { season, number: 1, deadline: Date.UTC(season, JULY + 1, 1) }));

const inAnnsSquad = (...codes: number[]) =>
  t.run(async (ctx) => {
    for (const playerId of codes) await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId });
  });
const ofPlayer = async (playerId: number, email = ANN) =>
  (await actingAs(t, email)).query(api.stars.playerStars.ofPlayer, { leagueId, playerId });

// Each shown test's players are in Ann's squad, so shown to her.

test("a player's stars for each role in each area he plays", async () => {
  await inAnnsSquad(SCORER.playerId, NEWCOMER.playerId);
  expect(await ofPlayer(SCORER.playerId)).toEqual(everyStrikerRole(5));
  expect(await ofPlayer(NEWCOMER.playerId)).toEqual(everyStrikerRole(UNSURE));
});

test("one with no counted match shows “—” for every role his positions play", async () => {
  await inAnnsSquad(UNUSED.playerId);
  expect(await ofPlayer(UNUSED.playerId)).toEqual(everyStrikerRole(NO_DATA));
});

test("the stars lookup gives an asked player's stars and throws for one it was not asked for (#1732)", async () => {
  await t.run(async (ctx) => {
    const starsOf = await starsLookup(ctx, [SCORER.playerId]);
    expect(starsOf(SCORER.playerId)).toEqual(everyStrikerRole(5));
    expect(() => starsOf(STEADY.playerId)).toThrow(starsLookupErrors.notAsked(STEADY.playerId));
  });
});

test("a league that shows no stars reads none, so the auto team and a first lineup drop each man on the slot's first role (#1582)", async () => {
  await t.run(async (ctx) => {
    expect((await starsLookupIn(ctx, [SCORER.playerId], { showsStars: true }))(SCORER.playerId)).toEqual(everyStrikerRole(5));
    expect((await starsLookupIn(ctx, [SCORER.playerId], { showsStars: false }))(SCORER.playerId)).toEqual([]);
  });
});

// S05.67 (#5058): a winger is rated in midfield's centre roles, as he plays its wide lanes, but is
// never shown one, so his best role is the best he can play.
test("S05.67: a winger's stars leave out the centre-mid roles he can't play, so his best is one he can", async () => {
  const WINGER: HeldPlayer = { playerId: 1108, name: "Winger", fullName: "Winger", clubId: ARSENAL.clubId, positions: ["W"] };
  const centre = { area: "midfield" as const, role: "attackingEight", stars: 4.5, perMatch: 6 };
  const wide = { area: "midfield" as const, role: "wideMidfielder", stars: 3, perMatch: 4 };
  await t.run(async (ctx) => {
    await insertPlayers(ctx, [WINGER]);
    await ctx.db.insert("playerRoleStars", { playerId: WINGER.playerId, matches: 3, ratings: [centre, wide] });
  });
  await inAnnsSquad(WINGER.playerId);
  const shown = await ofPlayer(WINGER.playerId);
  expect(shown).toEqual([{ area: "midfield", role: "wideMidfielder", stars: 3 }]);
  expect(bestFirst(shown!)[0].role).toBe("wideMidfielder");
});

describe("who is shown whose stars (spec/19, Role stars)", () => {
  test("hidden for a player neither in his squad nor scouted, another team's or a free agent", async () => {
    await inAnnsSquad(STEADY.playerId);
    expect(await ofPlayer(SCORER.playerId)).toBeNull();
    expect(await ofPlayer(STEADY.playerId)).toEqual(everyStrikerRole(3.5));
  });

  test("hidden, then shown once his scout's report is in, for him alone", async () => {
    await (await actingAs(t, ANN)).mutation(api.scouting.scouts.send, { leagueId, playerId: SCORER.playerId });
    expect(await ofPlayer(SCORER.playerId)).toBeNull();
    await elapse(t, SCOUT_TRIP_MS);
    expect(await ofPlayer(SCORER.playerId)).toEqual(everyStrikerRole(5));
    expect(await ofPlayer(SCORER.playerId, BOB)).toBeNull();
  });

  test("a player his team let go this season stays shown", async () => {
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.squads.squads.assign, { leagueId, playerId: BLANK.playerId, teamId: annsTeam });
    await commissioner.mutation(api.squads.squads.release, { leagueId, playerId: BLANK.playerId });
    expect(await ofPlayer(BLANK.playerId)).toEqual(everyStrikerRole(2.5));
  });

  test("a scouted player is hidden again once a new season starts", async () => {
    await (await actingAs(t, ANN)).mutation(api.scouting.scouts.send, { leagueId, playerId: SCORER.playerId });
    await elapse(t, SCOUT_TRIP_MS);
    await holdSeason(seasonStartYear(Date.now()) + 1);
    expect(await ofPlayer(SCORER.playerId)).toBeNull();
  });

  test("the season is the one the server holds, so a clock already in the next one changes nothing (#2046)", async () => {
    await (await actingAs(t, ANN)).mutation(api.scouting.scouts.send, { leagueId, playerId: SCORER.playerId });
    await elapse(t, SCOUT_TRIP_MS);
    vi.setSystemTime(Date.UTC(seasonStartYear(Date.now()) + 1, JULY, 1));
    expect(await ofPlayer(SCORER.playerId)).toEqual(everyStrikerRole(5));
  });

  test("with no season held yet, only his squad's are shown", async () => {
    await t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("rounds").collect()) await ctx.db.delete("rounds", _id);
    });
    await inAnnsSquad(STEADY.playerId);
    await (await actingAs(t, ANN)).mutation(api.scouting.scouts.send, { leagueId, playerId: SCORER.playerId });
    await elapse(t, SCOUT_TRIP_MS);
    expect(await ofPlayer(SCORER.playerId)).toBeNull();
    expect(await ofPlayer(STEADY.playerId)).toEqual(everyStrikerRole(3.5));
  });

  test("a commissioner who runs no team is shown none", async () => {
    expect(await ofPlayer(SCORER.playerId, COMMISSIONER)).toBeNull();
  });
});
