import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { topScorersOf, type SquadPlayer } from "../../../convex/scouting/clubSquad";
import { bySquadOrder } from "../../../convex/scouting/clubSquadOrder";
import { squadGroupOf } from "../../../convex/positions/positionTables";
import { inTenths } from "../../../convex/scoring/values";
import { refusals } from "../../../convex/shared/leagueAccess";
import { MINUTES_STAT, STARTS_STAT } from "../../../convex/stats/matchRecords";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ARSENAL, CHELSEA, insertGameweekStarts, insertLockedStatus, insertPlayers } from "../../support/convex/footballRows.harness";
import { availabilityIs } from "../../support/convex/lineupSquad.harness";
import { actingAs, ANN, teamName } from "../../support/convex/leagues.harness";
import { keepEveryScoutingPlayer } from "../../support/convex/playersList.harness";
import {
  at,
  cardTotalOf,
  GW1,
  GW2,
  KICKOFF,
  PALMER,
  refresh,
  RICE,
  SAKA,
  SAKA_GW1,
  SAKA_GW2,
  seasonPointsLeague,
  type PointsLeague,
} from "../../support/convex/seasonPoints.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A club page's Squad tab (#1937; spec/18 `S18.7`, `S18.8`, `S18.10`): Arsenal's current players,
// grouped GK, DEF, MID, AM, FWD, each with who holds him in the league, his season points as his
// card adds them up, his points in the last five finished gameweeks, his starts and minutes; and
// the club's top three scorers. Season points' league (seasonPoints.harness.ts): Ann holds Saka;
// Rice (CM, CB) goes on waivers here, and Raya, a keeper with no match, is a free agent.

const ARSENAL_KEEPER = { playerId: 1005, name: "Raya", fullName: "David Raya", clubId: ARSENAL.clubId, positions: ["GK" as const] };

let league: PointsLeague;
beforeEach(async () => {
  league = await seasonPointsLeague();
  await league.t.run(async (ctx) => {
    await insertPlayers(ctx, [ARSENAL_KEEPER]);
    await ctx.db.insert("waiverPlayers", { leagueId: league.leagueId, playerId: RICE.playerId, claimableFrom: KICKOFF });
    // Gameweeks 1 and 2 are read at full time; Saka started both.
    for (const { fixtureId } of [GW1, GW2]) await insertLockedStatus(ctx, fixtureId, KICKOFF);
    await insertGameweekStarts(ctx, Math.max(GW1.kickoff, GW2.kickoff));
    await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2026, playerId: SAKA.playerId, stats: { [MINUTES_STAT]: 154, [STARTS_STAT]: 2, appearances: 2 } });
  });
  await refresh(league, [SAKA.playerId, RICE.playerId, PALMER.playerId]);
  await keepEveryScoutingPlayer(league.t);
});

const clubSquadOf = async (clubId = ARSENAL.clubId) => (await actingAs(league.t, ANN)).query(api.scouting.clubSquad.ofClub, { leagueId: league.leagueId, clubId });
const squadRowOf = async (code: number) => (await clubSquadOf())!.players.find((player) => player.playerId === code)!;

test("every current player at the club, by group: GK, then DEF (Rice goes by CB, his first back to front), then AM", async () => {
  const { players } = (await clubSquadOf())!;
  expect(players.map(({ name, group }) => [name, group])).toEqual([
    ["Raya", "GK"],
    ["Rice", "DEF"],
    ["Saka", "AM"],
  ]);
});

test("each row says who holds him: an owner's team, Waivers, or a free agent", async () => {
  const ownerTeam = await league.t.run(async (ctx) => (await ctx.db.query("squadPlayers").first())!.teamId);
  expect(await squadRowOf(SAKA.playerId)).toMatchObject({ ownerTeamName: await teamName(league.t, ownerTeam), ownerTeamId: ownerTeam, mine: true, onWaivers: false });
  expect(await squadRowOf(RICE.playerId)).toMatchObject({ ownerTeamName: null, ownerTeamId: null, mine: false, onWaivers: true });
  expect(await squadRowOf(ARSENAL_KEEPER.playerId)).toMatchObject({ ownerTeamName: null, onWaivers: false });
});

test("his season points are his card's in the league, and '—' (null) with none priced", async () => {
  for (const code of [SAKA.playerId, RICE.playerId]) expect((await squadRowOf(code)).seasonPoints).toBe(await cardTotalOf(league, code));
  expect((await squadRowOf(ARSENAL_KEEPER.playerId)).seasonPoints).toBeNull();
});

test("the last finished gameweeks are the same for every row, each his card's points there, '—' where he didn't play", async () => {
  const squad = (await clubSquadOf())!;
  expect(squad.gameweeks).toEqual([1, 2]);
  expect((await squadRowOf(SAKA.playerId)).lastGameweeks).toEqual([at(SAKA_GW1, "W"), at(SAKA_GW2, "W")]);
  expect((await squadRowOf(RICE.playerId)).lastGameweeks).toEqual([(await cardTotalOf(league, RICE.playerId)), null]);
  expect((await squadRowOf(ARSENAL_KEEPER.playerId)).lastGameweeks).toEqual([null, null]);
});

test("his season's starts and minutes, 0 for a player with none", async () => {
  expect(await squadRowOf(SAKA.playerId)).toMatchObject({ starts: 2, minutes: 154 });
  expect(await squadRowOf(ARSENAL_KEEPER.playerId)).toMatchObject({ starts: 0, minutes: 0 });
});

test("S18.11: a row says whether he can play and why not, the admin's setting over the feed's", async () => {
  await availabilityIs(league.t, ARSENAL_KEEPER.playerId, "out", "Red Card Suspension");
  expect(await squadRowOf(ARSENAL_KEEPER.playerId)).toMatchObject({ availability: "out", availabilityReason: "Red Card Suspension" });
  expect(await squadRowOf(SAKA.playerId)).toMatchObject({ availability: "available", availabilityReason: null });

  await league.t.run((ctx) => ctx.db.insert("availabilitySettings", { playerId: SAKA.playerId, availability: "doubtful" }));
  expect(await squadRowOf(SAKA.playerId)).toMatchObject({ availability: "doubtful", availabilityReason: null });
});

test("S06.16, S05.59: a row says what keeps him out, the admin's pick over the feed's, injury for an out saved before he could pick", async () => {
  await league.t.run(async (ctx) => {
    const keeper = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", ARSENAL_KEEPER.playerId)).unique())!;
    await ctx.db.patch("players", keeper._id, { availability: "out", availabilityReason: "Red Card Suspension", sidelineKind: "suspension" });
    await ctx.db.insert("availabilitySettings", { playerId: SAKA.playerId, availability: "out", sidelineKind: "suspension" });
    await ctx.db.insert("availabilitySettings", { playerId: ARSENAL_KEEPER.playerId, availability: "out", sidelineKind: "injury" });
    await ctx.db.insert("availabilitySettings", { playerId: RICE.playerId, availability: "out" });
  });

  // Saka is fit by the feed and the keeper banned by it: each reads the admin's pick.
  expect(await squadRowOf(SAKA.playerId)).toMatchObject({ availability: "out", availabilityReason: null, sidelineKind: "suspension" });
  expect(await squadRowOf(ARSENAL_KEEPER.playerId)).toMatchObject({ availability: "out", availabilityReason: null, sidelineKind: "injury" });
  expect(await squadRowOf(RICE.playerId)).toMatchObject({ availability: "out", sidelineKind: "injury" });
});

test("the top scorers are the club's most season points, a player with none left out", async () => {
  const saka = await cardTotalOf(league, SAKA.playerId);
  expect((await clubSquadOf())!.topScorers).toEqual(
    [
      { playerId: SAKA.playerId, name: "Saka", seasonPoints: saka },
      { playerId: RICE.playerId, name: "Rice", seasonPoints: await cardTotalOf(league, RICE.playerId) },
    ].toSorted((one, other) => other.seasonPoints - one.seasonPoints),
  );
  expect(saka).toBe(inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W")));
});

test("a club not in the Premier League now has no squad", async () => {
  await league.t.run(async (ctx) => {
    const chelsea = (await ctx.db.query("clubs").withIndex("by_clubId", (q) => q.eq("clubId", CHELSEA.clubId)).unique())!;
    await ctx.db.patch("clubs", chelsea._id, { droppedAt: KICKOFF });
  });
  expect(await clubSquadOf(CHELSEA.clubId)).toBeNull();
  expect(await clubSquadOf(999)).toBeNull();
});

test("someone not in the league is refused", async () => {
  await expectRefused((await actingAs(league.t, "stranger@example.com")).query(api.scouting.clubSquad.ofClub, { leagueId: league.leagueId, clubId: ARSENAL.clubId }), refusals.notInLeague);
});

describe("the order", () => {
  const listed = (name: string, group: SquadPlayer["group"], seasonPoints: number | null) => ({ name, group, seasonPoints });

  test("by group, most season points first in each, a man with none after a man on nought, then by name", () => {
    const men = [listed("Trialist", null, null), listed("White", "DEF", null), listed("Mosquera", "DEF", 0), listed("Saliba", "DEF", 61), listed("Gabriel", "DEF", 66), listed("Raya", "GK", 58), listed("Hincapié", "DEF", 61)];
    expect(men.toSorted(bySquadOrder).map(({ name }) => name)).toEqual(["Raya", "Gabriel", "Hincapié", "Saliba", "Mosquera", "White", "Trialist"]);
  });
});

describe("the groups", () => {
  test.each([
    [["GK"], "GK"],
    [["CB", "CDM"], "DEF"],
    [["WB"], "DEF"],
    [["CM"], "MID"],
    [["W", "ST"], "AM"],
    [["CAM"], "AM"],
    [["SS"], "FWD"],
    [["ST"], "FWD"],
    [[], null],
  ] as const)("%j goes in %s", (positions, group) => {
    expect(squadGroupOf(positions)).toBe(group);
  });
});

describe("the top scorers", () => {
  const row = (code: number, name: string, seasonPoints: number | null) =>
    ({ playerId: code, name, seasonPoints }) as SquadPlayer;

  test("a tie goes to points per game, and only three are named", () => {
    const rows = [row(1, "Aaa", 20), row(2, "Bbb", 30), row(3, "Ccc", 30), row(4, "Ddd", 10), row(5, "Eee", null)];
    const appearances = new Map([[1, 4], [2, 6], [3, 5], [4, 1]]);
    expect(topScorersOf(rows, (code) => appearances.get(code)!).map(({ name }) => name)).toEqual(["Ccc", "Bbb", "Aaa"]);
  });
});
