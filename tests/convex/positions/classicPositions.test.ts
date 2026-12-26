import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Position } from "../../../convex/positions/positionTables";
import { ARSENAL, insertClubs, insertPlayers, insertSeasonPoints, setLines } from "../../support/convex/footballRows.harness";
import { ALL, BY_NAME, keepEveryScoutingPlayer, playersListed } from "../../support/convex/playersList.harness";
import { teamSquadOf } from "../../support/convex/screenReads.harness";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";

// What a classic league's screens are sent as a player's position (spec/22 S22.22): his line, never
// his real positions, and nothing for one with no line yet.

const player = (code: number, name: string, positions: Position[]) => ({ playerId: code, name, fullName: name, clubId: ARSENAL.clubId, positions });
const WINGER = player(1001, "Winger", ["W", "ST"]);
const RIVAL = player(1003, "Rival", ["CAM"]);
const SEASON_BEFORE = 2025;
const NEW_MAN = player(1002, "New man", ["CB"]);

async function leagueOf(classic: boolean): Promise<{ t: TestConvex; leagueId: Id<"leagues"> }> {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic });
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [WINGER, NEW_MAN]);
    await setLines(ctx, new Map([[WINGER.playerId, "AM"]]));
    // The new man has no line: no admin's, no starts and no label.
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", NEW_MAN.playerId)).unique();
    await ctx.db.patch("playerPositions", row!._id, { line: undefined });
    for (const { playerId } of [WINGER, NEW_MAN]) await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId });
  });
  return { t, leagueId };
}

let classic: Awaited<ReturnType<typeof leagueOf>>;
beforeEach(async () => {
  classic = await leagueOf(true);
});

const positionsOf = (players: readonly { playerId: number; positions: readonly string[] }[]) => new Map(players.map(({ playerId, positions }) => [playerId, positions]));

test("S22.22 the squad shows each man at his line, one with none at nothing, and says the league plays classic", async () => {
  const squad = (await teamSquadOf(await actingAs(classic.t, ANN), classic.leagueId))!;
  const positions = positionsOf(squad.players);
  expect(positions.get(WINGER.playerId)).toEqual(["AM"]);
  expect(positions.get(NEW_MAN.playerId)).toEqual([]);
  expect(squad.mode).toMatchObject({ classic: true, scoresRoles: false });
});

test("S22.22 Scouting lists them the same, and finds him under AM, never W", async () => {
  const ann = await actingAs(classic.t, ANN);
  const listed = async (position: "AM" | "W" | null) => (await playersListed(ann, classic.leagueId, { filters: { ...ALL, position }, sort: BY_NAME, stat: null })).players;
  expect(positionsOf(await listed(null))).toEqual(new Map<number, string[]>([[NEW_MAN.playerId, []], [WINGER.playerId, ["AM"]]]));
  expect((await listed("AM")).map(({ playerId }) => playerId)).toEqual([WINGER.playerId]);
  expect(await listed("W")).toEqual([]);
});

test("S22.22 his card names his line", async () => {
  const card = await (await actingAs(classic.t, ANN)).query(api.playerCard.playerCard.card, { leagueId: classic.leagueId, playerId: WINGER.playerId, now: Date.now() });
  expect(card!.positions).toEqual(["AM"]);
});

test("S22.22 he ranks among the men who share his line, by his points there", async () => {
  await classic.t.run(async (ctx) => {
    await insertPlayers(ctx, [RIVAL]);
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", RIVAL.playerId)).unique();
    await ctx.db.patch("playerPositions", row!._id, { line: "AM" });
    await insertSeasonPoints(ctx, SEASON_BEFORE, WINGER.playerId, { W: 200 }, { AM: 80 });
    await insertSeasonPoints(ctx, SEASON_BEFORE, RIVAL.playerId, { CAM: 50 }, { AM: 90 });
  });
  await keepEveryScoutingPlayer(classic.t);
  const rank = await (await actingAs(classic.t, ANN)).query(api.playerCard.positionRank.atPosition, { leagueId: classic.leagueId, playerId: WINGER.playerId, position: "AM" });
  expect(rank).toEqual({ place: 2, of: 2 });
});

test("a league that isn't classic is sent his real positions, whatever his line", async () => {
  const { t, leagueId } = await leagueOf(false);
  const squad = (await teamSquadOf(await actingAs(t, ANN), leagueId))!;
  expect(positionsOf(squad.players).get(WINGER.playerId)).toEqual(["W", "ST"]);
});
