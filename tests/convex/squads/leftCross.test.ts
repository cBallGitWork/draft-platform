import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { availabilityIs, leavesLeague } from "../../support/convex/lineupSquad.harness";
import { ANN, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, PALMER, SAKA, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { teamSquadOf } from "../../support/convex/screenReads.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";

// A man who has left the Premier League carries the red cross on his squad, as an injured man does
// (spec/12 `S12.69`), and stays on it until dropped (`S12.4`). The pitch, the bench and his card
// read the same flag (shared/playerAvailability.ts `flagOf`).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  let teams: Id<"teams">[];
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, PALMER]);
    for (const { playerId } of [SAKA, PALMER]) await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId });
  });
});

const squadRowOf = async (code: number) => (await teamSquadOf(await actingAs(t, ANN), leagueId)).players.find((each) => each.playerId === code)!;
const RED_CROSS = { availability: "out", sidelineKind: "injury", availabilityReason: null, noGame: false };

describe("S12.69: on his squad, a man who has left the Premier League", () => {
  test("wears the red cross once the feed drops him, whatever his last flag said", async () => {
    await availabilityIs(t, PALMER.playerId, "doubtful", "Knock - 50% chance of playing");
    await leavesLeague(t, PALMER.playerId);
    expect(await squadRowOf(PALMER.playerId)).toMatchObject({ gone: true, ...RED_CROSS });
  });

  test("wears the red cross once he moves to another competition's club, over a ban the admin set", async () => {
    await t.run(async (ctx) => {
      const palmer = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", PALMER.playerId)).unique();
      await ctx.db.patch("players", palmer!._id, { competition: SCOTTISH });
      await ctx.db.insert("availabilitySettings", { playerId: PALMER.playerId, availability: "out", sidelineKind: "suspension" });
    });
    expect(await squadRowOf(PALMER.playerId)).toMatchObject({ gone: true, ...RED_CROSS });
  });

  test("leaves the man still in it as he is", async () => {
    await leavesLeague(t, PALMER.playerId);
    expect(await squadRowOf(SAKA.playerId)).toMatchObject({ gone: false, availability: "available", sidelineKind: null });
  });
});
