import { beforeEach, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { actingAs, teamName, type TestConvex, ANN } from "../../support/convex/leagues.harness";
import { ARSENAL, GONE, PALMER, RICE, SAKA, insertDroppedPlayer } from "../../support/convex/footballRows.harness";
import { serverList } from "../../support/convex/playersList.harness";
import { scoutingLeague } from "../../support/convex/scouting.harness";

// Scouting's players list keeps the selected player (#1551): asked with his code, it returns his
// row whatever club is chosen, so his panel follows a pickup, a claim or a drop that takes him out
// of the list. Who holds him and his position are filtered in the browser (#1552), so only the
// club leaves him out here. The list itself is tests/convex/scouting/playersList.test.ts's.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
// Saka is Ann's; Rice and Palmer are free agents.
beforeEach(async () => {
  ({ t, leagueId, teams } = await scoutingLeague([SAKA, RICE, PALMER]));
  await t.run(async (ctx) => {
    await insertDroppedPlayer(ctx, GONE, Date.now());
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: SAKA.playerId });
  });
});

/** The list as Ann reads it for one club (null for every club), keeping the player with `keep` when given. */
const listAs = async (clubId: number | null, keep?: number) =>
  serverList(await actingAs(t, ANN), { leagueId, clubId, stat: null, keep });
const rowIn = async (code: number) => (await listAs(null)).players.find((player) => player.playerId === code);

test("none is asked: there is no kept row", async () => {
  expect((await listAs(null)).kept).toBeUndefined();
});

test("one at the chosen club is his row in the list", async () => {
  const { players, kept } = await listAs(ARSENAL.clubId, RICE.playerId);
  expect(kept).toEqual(players.find((player) => player.playerId === RICE.playerId));
});

test("one picked up comes back with his new owner", async () => {
  await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: RICE.playerId }));
  const { kept } = await listAs(ARSENAL.clubId, RICE.playerId);
  expect(kept?.ownerTeamName).toBe(await teamName(t, teams[0]));
});

test("one at a club the filter leaves out is read on his own, his row as the list would have it", async () => {
  const { players, kept } = await listAs(ARSENAL.clubId, PALMER.playerId);
  expect(players.map((player) => player.name).sort()).toEqual(["Rice", "Saka"]);
  expect(kept).toEqual(await rowIn(PALMER.playerId));
});

test("one who has left the Premier League is null", async () => {
  expect((await listAs(null, GONE.playerId)).kept).toBeNull();
  expect((await listAs(ARSENAL.clubId, GONE.playerId)).kept).toBeNull();
});
