import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ADMIN, COMMISSIONER, OUTSIDER, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { draftSteps } from "../../support/convex/draft.harness";

// The draft room's reads (spec/04, The draft room; #1098): the board's picks, each with its
// player's club and position, the caller's team and the pick time; and whether the room is in the
// menu, which it leaves once the draft is over (Craig, 4 Nov 2026, on #1098).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const SAKA: HeldPlayer = { playerId: 101, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL.clubId, positions: ["W"] };
const PALMER: HeldPlayer = { playerId: 201, name: "Palmer", fullName: "Cole Palmer", clubId: CHELSEA.clubId, positions: ["CAM"] };
/** A striker the admin has also given support striker, SS first (#1790). */
const JACKSON: HeldPlayer = { playerId: 202, name: "Jackson", fullName: "Nicolas Jackson", clubId: CHELSEA.clubId, positions: ["SS", "ST"] };

const { as, pickAndWait: pick } = draftSteps(() => ({ t, leagueId }));
const board = async (email: string) => (await as(email)).query(api.draft.draftBoard.ofLeague, { leagueId });
const inMenu = async (email: string) => (await as(email)).query(api.draft.draftBoard.inMenu, { leagueId });

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, PALMER, JACKSON]);
    for (const row of await ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", leagueId)).collect()) {
      await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, squad: { size: { minimum: 1, maximum: 1 }, minimumByArea: null, maxPerClub: null } } });
    }
  });
});

describe("the board", () => {
  test("holds no picks before the draft, with the caller's team and the league's pick time", async () => {
    expect(await board(ANN)).toEqual({ picks: [], yourTeamId: teams[0], pickSeconds: 90, yourAutoPick: { on: false, timeouts: 0, limit: 2 }, tradedPicks: [], maxPerClub: null, lastPickAt: null });
    expect(await board(COMMISSIONER)).toMatchObject({ yourTeamId: null });
  });

  test("holds each pick made, first first, with its player's club and first position", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, SAKA.playerId);
    await pick(BOB, PALMER.playerId);

    expect((await board(BOB)).picks).toEqual([
      { pick: 1, teamId: teams[0], auto: false, player: { playerId: SAKA.playerId, name: "Saka", clubShortName: "ARS", position: "W" } },
      { pick: 2, teamId: teams[1], auto: false, player: { playerId: PALMER.playerId, name: "Palmer", clubShortName: "CHE", position: "CAM" } },
    ]);
  });

  test("says when the last pick was made", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, SAKA.playerId);
    await pick(BOB, PALMER.playerId);
    const rows = await t.run((ctx) => ctx.db.query("draftPicks").withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId)).collect());
    expect((await board(BOB)).lastPickAt).toBe(rows[1].at);
  });

  test("names a pick's main position as his card and Scouting do, skipping an unpriced SS for his ST (#1790)", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, JACKSON.playerId);

    expect(cardOpensAt(JACKSON.positions)).toBe("ST");
    expect((await board(ANN)).picks[0].player).toMatchObject({ playerId: JACKSON.playerId, position: cardOpensAt(JACKSON.positions) });
  });

  test("S04.27 keeps a pick at the position he was drafted at when his positions change during the draft", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, SAKA.playerId);
    const admin = await as(ADMIN);
    await admin.mutation(api.positions.playerPositions.setPosition, { playerId: SAKA.playerId, position: "CM" });
    await admin.mutation(api.positions.playerPositions.removePosition, { playerId: SAKA.playerId, position: "W" });

    expect((await board(ANN)).picks[0].player).toMatchObject({ playerId: SAKA.playerId, position: "W" });
  });

  test("is refused to anyone outside the league", async () => {
    await expectRefused(board(OUTSIDER), refusals.notInLeague);
  });
});

describe("the draft room is in the menu", () => {
  test("from the start, through the draft, and leaves it once the last pick is made", async () => {
    expect(await inMenu(ANN)).toBe(true);
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, SAKA.playerId);
    expect(await inMenu(ANN)).toBe(true);
    await pick(BOB, PALMER.playerId);
    expect(await inMenu(ANN)).toBe(false);
  });
});
