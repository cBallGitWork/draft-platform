import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { HeldByFilter } from "../../../convex/scouting/playersList";
import { ALL, playersListed } from "../../support/convex/playersList.harness";
import { ANN, BOB, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, PALMER, RICE, SAKA, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";

// A man who has left the Premier League is listed nowhere (spec/12 `S12.69`): Scouting's list,
// under every Show choice, owned included, which is also the waivers list, the free agents list and
// the draft room's list (draft/draftPlayers.ts: "The list itself is Scouting's"). He stays on his
// team's squad until dropped (`S12.4`), so being held keeps him off no list but this one.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, RICE, PALMER]);
    // Saka, still in the Premier League, is Ann's; Palmer, who will be sold abroad, is Bob's; Rice,
    // who will be released, is on the league's waivers.
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: SAKA.playerId });
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId });
    await ctx.db.insert("waiverPlayers", { leagueId, playerId: RICE.playerId, claimableFrom: Date.now() });
  });
});

/** Palmer moves to another competition's club and the feed drops Rice, both still held where they were. */
const bothLeave = () =>
  t.run(async (ctx) => {
    const [palmer, rice] = await Promise.all([PALMER, RICE].map(({ playerId }) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", playerId)).unique()));
    await ctx.db.patch("players", palmer!._id, { competition: SCOTTISH });
    await ctx.db.patch("players", rice!._id, { droppedAt: Date.now() });
  });

const namesUnder = async (availability: HeldByFilter) =>
  (await playersListed(await actingAs(t, ANN), leagueId, { filters: { ...ALL, availability } })).players.map(({ name }) => name);

describe("S12.69: a man who has left the Premier League", () => {
  test("is listed before he goes, so the list is the one he leaves", async () => {
    expect(await namesUnder("all")).toEqual(["Palmer", "Rice", "Saka"]);
    expect(await namesUnder("owned")).toEqual(["Palmer", "Saka"]);
    expect(await namesUnder("onWaivers")).toEqual(["Rice"]);
  });

  test.each<HeldByFilter>(["all", "freeAgents", "onWaivers", "owned"])("isn't in Scouting's list shown as %s, held or on waivers", async (availability) => {
    await bothLeave();
    const names = await namesUnder(availability);
    expect(names).not.toContain("Palmer");
    expect(names).not.toContain("Rice");
  });

  test("leaves the rest listed", async () => {
    await bothLeave();
    expect(await namesUnder("all")).toEqual(["Saka"]);
    expect(await namesUnder("owned")).toEqual(["Saka"]);
  });
});
