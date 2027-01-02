import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { clockHourOf } from "../../../convex/home/homeAt";
import { findRow } from "../../../convex/positions/playerPositions";
import type { Start } from "../../../convex/positions/positions";
import { POSITIONS } from "../../../convex/positions/positionTables";
import { keepScoutingPlayer } from "../../../convex/scouting/scoutingPlayers";
import { insertSeasonPoints } from "../../support/convex/footballRows.harness";
import { COMMISSIONER, actingAs, ANN } from "../../support/convex/leagues.harness";
import { CENTRE_BACK, HOLDING, played } from "../../support/convex/positionStarts.harness";
import {
  at,
  cardTotalOf,
  GW1,
  KICKOFF,
  PALMER,
  RICE,
  RICE_GW1,
  SAKA,
  list,
  pointsListed,
  refresh,
  seasonPointsLeague,
  type PointsLeague,
} from "../../support/convex/seasonPoints.harness";

// Scouting's season points before the new season's first match (spec/19; #956): last season's,
// under the site's scoring as it stands (stats/seasonPoints.ts `rebuildPast` prices them), at his main
// position now, with no league's overrides; a newcomer not in last season's data is "—" (null),
// sorted below every figure; and the list names the season they are from, for "Pts 25/26" (Craig,
// 6 Nov 2026). The harness holds 2026/27's matches, none priced until `refresh`.

const LAST_SEASON = 2025;
/** The same points at every position. */
const everywhere = (points: number) => Object.fromEntries(POSITIONS.map((position) => [position, points]));

let league: PointsLeague;
beforeEach(async () => {
  league = await seasonPointsLeague();
  // Saka was on 0 at every position, Rice is a CB now (his card opens there); Palmer is a newcomer.
  await league.t.run(async (ctx) => {
    await insertSeasonPoints(ctx, LAST_SEASON, SAKA.playerId, everywhere(0));
    await insertSeasonPoints(ctx, LAST_SEASON, RICE.playerId, { ...everywhere(150), CB: 180 });
  });
});

test("before the first match is priced, each player's points are last season's at his main position now, null for a newcomer", async () => {
  expect(Object.fromEntries(await pointsListed(league))).toEqual({ [SAKA.playerId]: 0, [RICE.playerId]: 180, [PALMER.playerId]: null });
  expect((await list(league)).pointsSeason).toBe(LAST_SEASON);
});

test("sorted by points, a newcomer goes below every figure, 0 included, either way", async () => {
  const names = async (descending: boolean) => (await list(league, { by: "points", descending })).players.map((player) => player.name);
  expect(await names(true)).toEqual(["Rice", "Saka", "Palmer"]);
  expect(await names(false)).toEqual(["Saka", "Rice", "Palmer"]);
});

test("a league's override doesn't count in last season's points: every league sees the same figure", async () => {
  await league.t.run(async (ctx) => {
    await ctx.db.insert("pointsOverrides", {
      leagueId: league.leagueId,
      gameweek: GW1.gameweek!,
      fixtureId: GW1.fixtureId,
      playerId: RICE.playerId,
      points: 20,
      reason: "The feed was wrong",
      by: COMMISSIONER,
      at: KICKOFF,
    });
  });
  expect((await pointsListed(league)).get(RICE.playerId)).toBe(180);
});

test("once the new season's first match is priced, they are this season's, and the list no longer names a season", async () => {
  await refresh(league);
  const points = await pointsListed(league);
  expect(points.get(RICE.playerId)).not.toBe(180);
  expect(points.get(RICE.playerId)).not.toBeNull();
  expect((await list(league)).pointsSeason).toBeNull();
});

test("with no past season priced, the list shows this season's, all null before the first match", async () => {
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("playerSeasonPoints").collect()) await ctx.db.delete("playerSeasonPoints", row._id);
  });
  expect([...(await pointsListed(league)).values()].every((points) => points === null)).toBe(true);
  expect((await list(league)).pointsSeason).toBeNull();
});

test("compare shows the same last-season figures", async () => {
  const compared = await (await actingAs(league.t, ANN)).query(api.scouting.compare.players, {
    leagueId: league.leagueId,
    codes: [RICE.playerId, PALMER.playerId],
    stat: null,
  });
  expect(compared.map((player) => player.seasonPoints)).toEqual([180, null]);
});

describe("a player with no position (spec/19)", () => {
  /** Takes Rice's positions away and gives him `starts`, too few anywhere to give one. */
  async function noPositionAfter(starts: Start[]) {
    await league.t.run(async (ctx) => {
      const row = (await findRow(ctx, RICE.playerId))!;
      await ctx.db.patch("playerPositions", row._id, { set: [], starts });
      await keepScoutingPlayer(ctx, RICE.playerId);
    });
  }

  test("S19.6: his points are at the position his starts give most, approved or not", async () => {
    await noPositionAfter(played(CENTRE_BACK, HOLDING, HOLDING));
    expect((await pointsListed(league)).get(RICE.playerId)).toBe(150);
    expect((await list(league)).players.find((player) => player.playerId === RICE.playerId)!.positions).toEqual([]);
  });

  test("S19.6: compare prices him there too", async () => {
    await noPositionAfter(played(HOLDING, CENTRE_BACK, CENTRE_BACK));
    const compared = await (await actingAs(league.t, ANN)).query(api.scouting.compare.players, {
      leagueId: league.leagueId,
      codes: [RICE.playerId, PALMER.playerId],
      stat: null,
    });
    expect(compared.map((player) => player.seasonPoints)).toEqual([180, null]);
  });

  test("S19.6: this season, one no start places reads '—', and one his starts place has his points there", async () => {
    await refresh(league);
    await noPositionAfter([]);
    expect((await pointsListed(league)).get(RICE.playerId)).toBeNull();
    await noPositionAfter(played(CENTRE_BACK));
    expect((await pointsListed(league)).get(RICE.playerId)).toBe(at(RICE_GW1, "CB"));
  });

  test("S19.6, S12.34, S12.1: held, his card, the Squad tab and his team's page show Scouting's figure, and still no position", async () => {
    const teamId = await league.t.run(async (ctx) => (await ctx.db.query("squadPlayers").first())!.teamId);
    await league.t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId: league.leagueId, teamId, playerId: RICE.playerId }));
    await refresh(league);
    await noPositionAfter(played(HOLDING, CENTRE_BACK, CENTRE_BACK));
    const ann = await actingAs(league.t, ANN);
    const squadTab = await ann.query(api.squads.teamSquad.ofMyTeam, { leagueId: league.leagueId, hour: clockHourOf(KICKOFF) });
    const teamPage = await ann.query(api.squads.otherSquad.ofTeam, { leagueId: league.leagueId, teamId });
    const card = (await ann.query(api.playerCard.playerCard.card, { leagueId: league.leagueId, playerId: RICE.playerId, now: KICKOFF }))!;
    const rice = <T extends { playerId: number }>(players: T[]) => players.find((player) => player.playerId === RICE.playerId)!;

    expect((await pointsListed(league)).get(RICE.playerId)).toBe(at(RICE_GW1, "CB"));
    expect(await cardTotalOf(league, RICE.playerId)).toBe(at(RICE_GW1, "CB"));
    expect(rice(squadTab.players).seasonPoints).toBe(at(RICE_GW1, "CB"));
    expect(rice(teamPage.players).seasonPoints).toBe(at(RICE_GW1, "CB"));
    expect([card.positions, rice(squadTab.players).positions, rice(teamPage.players).positions]).toEqual([[], [], []]);
  });
});
