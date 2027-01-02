import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { per90Stats } from "../../../convex/scouting/per90Figures";
import { refusals } from "../../../convex/shared/leagueAccess";
import { MANAGERS, actingAs, teamName, type TestConvex, ANN, BOB } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, PALMER as CAM_PALMER, SAKA, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { holdSeasonTotals, scoutingLeague } from "../../support/convex/scouting.harness";
import { expectRefused } from "../../support/convex/test.harness";

// Two players side by side (#373, spec/19 The players list; the approved picture's compare, #1028):
// who each is and who owns him in the league, his minutes over the season and the first's area's
// stats, each with his total and per 90 (how they are ranked is per90.test.ts's). Season points
// are "—" (null) here, with none priced; that they match the list's is
// tests/convex/stats/seasonPoints.test.ts's.

const PALMER: HeldPlayer = { ...CAM_PALMER, positions: ["CAM", "W"] };
/** Held by the football sync, with no match yet. */
const NEW_BOY: HeldPlayer = { playerId: 1005, name: "New", fullName: "New Boy", clubId: CHELSEA.clubId, positions: [] };

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await scoutingLeague([SAKA, PALMER, NEW_BOY], [ANN, BOB]));
  await t.run(async (ctx) => {
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: SAKA.playerId });
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 180, goals_scored: 3, assists: 1 });
    await holdSeasonTotals(ctx, PALMER.playerId, { minutes: 90, assists: 3 });
  });
});

const compareAs = async (email: string, codes: number[]) => (await actingAs(t, email)).query(api.scouting.compare.players, { leagueId, codes, stat: null });

test("two players side by side, in the order asked: who each is, his minutes and the first's area's stats, each total and per 90", async () => {
  const [saka, palmer] = await compareAs(ANN, [SAKA.playerId, PALMER.playerId]);
  expect(saka).toMatchObject({ playerId: SAKA.playerId, name: "Saka", fullName: "Bukayo Saka", club: ARSENAL, positions: ["W"], ownerTeamName: await teamName(t, teams[0]), seasonPoints: null, minutes: 180 });
  expect(palmer).toMatchObject({ playerId: PALMER.playerId, name: "Palmer", club: CHELSEA, positions: ["CAM", "W"], ownerTeamName: null, seasonPoints: null, minutes: 90 });
  expect(saka.figures.map(({ stat }) => stat)).toEqual(per90Stats("attackingMidfield", null));
  expect(saka.figures[0]).toMatchObject({ stat: "goals_scored", total: 3, perNinety: 1.5 });
  expect(palmer.figures[1]).toMatchObject({ stat: "assists", total: 3, perNinety: 3 });
});

test("a released player is on waivers, from when a run may take him; an owned one and a free agent aren't", async () => {
  const claimableFrom = Date.UTC(2026, 10, 11, 14);
  await t.run((ctx) => ctx.db.insert("waiverPlayers", { leagueId, playerId: PALMER.playerId, claimableFrom }));
  expect((await compareAs(ANN, [PALMER.playerId, SAKA.playerId])).map(({ onWaivers }) => onWaivers)).toEqual([{ claimableFrom }, null]);
  expect((await compareAs(ANN, [NEW_BOY.playerId, SAKA.playerId]))[0].onWaivers).toBeNull();
});

test("a player with no minutes has no figure per 90; with the first's position unknown, no rows at all", async () => {
  const [, newBoy] = await compareAs(ANN, [SAKA.playerId, NEW_BOY.playerId]);
  expect(newBoy.minutes).toBe(0);
  expect(newBoy.figures[0]).toEqual({ stat: "goals_scored", total: 0, perNinety: null, percentile: null });
  expect((await compareAs(ANN, [NEW_BOY.playerId, SAKA.playerId]))[1].figures).toEqual([]);
});

test.each([
  ["one player", [SAKA.playerId]],
  ["three players", [SAKA.playerId, PALMER.playerId, NEW_BOY.playerId]],
  ["the same player twice", [SAKA.playerId, SAKA.playerId]],
])("asking for %s is refused", async (_, codes) => {
  await expect(compareAs(ANN, codes)).rejects.toThrow("Compare 2 different players");
});

test("a player the football sync doesn't hold is refused", async () => {
  await expect(compareAs(ANN, [SAKA.playerId, 404])).rejects.toThrow("No player 404 is held to compare");
});

test("anyone in the league may compare; someone not in it is refused", async () => {
  expect(await compareAs(BOB, [SAKA.playerId, PALMER.playerId])).toHaveLength(2);
  await expectRefused(compareAs(MANAGERS[3], [SAKA.playerId, PALMER.playerId]), refusals.notInLeague);
});
