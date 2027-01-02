import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ADMIN, COMMISSIONER, OUTSIDER, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { changeEveryRules, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { positionsShort } from "../../../convex/draft/fieldsEleven";
import { latestRules } from "../../../convex/rules/rulesHistory";
import type { Area } from "../../../convex/lineup/pitch";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { pickGapPasses } from "../../support/convex/pickWindow.harness";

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

const { as, pickAndWait: pick, pick: pickNoWait, pass } = draftSteps(() => ({ t, leagueId }));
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
    expect(await board(ANN)).toEqual({ picks: [], yourTeamId: teams[0], pickSeconds: 90, yourAutoPick: { on: false, timeouts: 0, limit: 2 }, tradedPicks: [], maxPerClub: null, lastPickAt: null, stillNeed: [], stillNeedForEleven: [] });
    expect(await board(COMMISSIONER)).toMatchObject({ yourTeamId: null });
  });

  test("holds each pick made, first first, with its player's club and first position", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pick(ANN, SAKA.playerId);
    await pick(BOB, PALMER.playerId);

    expect((await board(BOB)).picks).toEqual([
      { pick: 1, teamId: teams[0], auto: false, player: { playerId: SAKA.playerId, name: "Saka", clubShortName: "ARS", clubName: "Arsenal", position: "W" } },
      { pick: 2, teamId: teams[1], auto: false, player: { playerId: PALMER.playerId, name: "Palmer", clubShortName: "CHE", clubName: "Chelsea", position: "CAM" } },
    ]);
  });

  test("S04.79: marks a pick the draft made as its manager's clock ran out 'missed', and none he chose auto-pick for", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });
    await pass(FIRST_PICK_MS);
    await (await as(BOB)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
    await pass(PICK_GAP_MS);

    expect((await board(BOB)).picks.map(({ auto, missed }) => ({ auto, missed }))).toEqual([
      { auto: true, missed: true },
      { auto: true, missed: undefined },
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

describe("whose pick is on the clock, for the top bar", () => {
  const yourPickNow = async (email: string) => (await as(email)).query(api.draft.draftBoard.yourPickNow, { leagueId });
  const start = async () => (await as(COMMISSIONER)).mutation(api.draft.draftStart.start, { leagueId });

  test("S12.67 yes for the team on the clock and no for the others, then yes for the next team as soon as the pick is made", async () => {
    expect(await yourPickNow(ANN)).toBe(false);
    await start();
    expect(await yourPickNow(ANN)).toBe(true);
    expect(await yourPickNow(BOB)).toBe(false);
    await pickNoWait(ANN, SAKA.playerId);
    expect(await yourPickNow(ANN)).toBe(false);
    expect(await yourPickNow(BOB)).toBe(true);
    await pickGapPasses(t);
    await pick(BOB, PALMER.playerId);
    expect(await yourPickNow(BOB)).toBe(false);
  });

  test("S12.67 no while the draft is paused", async () => {
    await start();
    await (await as(COMMISSIONER)).mutation(api.draft.draftPause.pause, { leagueId });
    expect(await yourPickNow(ANN)).toBe(false);
  });

  test("S12.67 no for a team auto-pick picks for as its clock starts", async () => {
    await start();
    await (await as(BOB)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
    await pickNoWait(ANN, SAKA.playerId);
    expect(await yourPickNow(BOB)).toBe(false);
  });

  test("S12.67 no, never a refusal, for someone with no team in the league or signed out", async () => {
    await start();
    expect(await yourPickNow(COMMISSIONER)).toBe(false);
    expect(await yourPickNow(OUTSIDER)).toBe(false);
    expect(await t.query(api.draft.draftBoard.yourPickNow, { leagueId })).toBe(false);
  });
});

describe("what you still need (S04.48)", () => {
  const KEEPER: HeldPlayer = { playerId: 301, name: "Raya", fullName: "David Raya", clubId: ARSENAL.clubId, positions: ["GK"] };
  const BACK: HeldPlayer = { playerId: 302, name: "Saliba", fullName: "William Saliba", clubId: ARSENAL.clubId, positions: ["CB"] };
  const OTHER_BACK: HeldPlayer = { playerId: 303, name: "Colwill", fullName: "Levi Colwill", clubId: CHELSEA.clubId, positions: ["CB"] };
  const SPARES = [401, 402, 403, 404].map((code) => midfielder(code));
  const { start } = draftSteps(() => ({ t, leagueId }));
  /** Squads of 4, with these minimums, at once in every rules row. */
  const needing = (minimums: Partial<Record<Area, number>>, change: Partial<LeagueRules> = {}) =>
    changeEveryRules(t, leagueId, (rules) => ({
      ...rules,
      ...change,
      squad: { size: { minimum: 1, maximum: 4 }, minimumByArea: { ...NO_AREA_MINIMUMS, ...minimums }, maxPerClub: null },
    }));
  const stillNeed = async (email = ANN) => (await board(email)).stillNeed;

  beforeEach(async () => {
    await t.run((ctx) => insertPlayers(ctx, [KEEPER, BACK, OTHER_BACK, ...SPARES]));
  });

  test("S04.48 a new squad needs every minimum, back to front", async () => {
    await needing({ goalkeeper: 1, defence: 2, attack: 1 });
    await start();
    expect(await stillNeed()).toEqual([
      { area: "goalkeeper", count: 1 },
      { area: "defence", count: 2 },
      { area: "attack", count: 1 },
    ]);
  });

  test("S04.48 a man who plays two areas fills whichever helps", async () => {
    // Palmer plays attacking midfield and attack; Saka, picked after him, attacking midfield.
    await needing({ attackingMidfield: 1, attack: 1 });
    await start();
    await pick(ANN, PALMER.playerId);
    expect(await stillNeed()).toHaveLength(1);
    await pick(BOB, SPARES[0].playerId);
    await pick(BOB, SPARES[1].playerId);
    await pick(ANN, SAKA.playerId);
    expect(await stillNeed()).toEqual([]);
  });

  test("S04.48 a position he has lost since he was drafted still counts", async () => {
    await needing({ goalkeeper: 1, defence: 1 });
    await start();
    await pick(ANN, KEEPER.playerId);
    const admin = await as(ADMIN);
    await admin.mutation(api.positions.playerPositions.setPosition, { playerId: KEEPER.playerId, position: "CB" });
    await admin.mutation(api.positions.playerPositions.removePosition, { playerId: KEEPER.playerId, position: "GK" });
    expect(await stillNeed()).toEqual([{ area: "defence", count: 1 }]);
  });

  test("S04.48 none once every minimum is met, and only the caller's own team's", async () => {
    await needing({ defence: 2 });
    await start();
    await pick(ANN, BACK.playerId);
    await pick(BOB, SPARES[0].playerId);
    await pick(BOB, SPARES[1].playerId);
    await pick(ANN, OTHER_BACK.playerId);
    expect(await stillNeed()).toEqual([]);
    expect(await stillNeed(BOB)).toEqual([{ area: "defence", count: 2 }]);
  });

  test("S04.48 none before the start, nor for someone who runs no team", async () => {
    await needing({ goalkeeper: 1 });
    expect(await stillNeed()).toEqual([]);
    await start();
    expect(await stillNeed(COMMISSIONER)).toEqual([]);
  });

  test("S04.48 none in a classic league", async () => {
    await needing({ goalkeeper: 1 }, { classic: true });
    await start();
    expect(await stillNeed()).toEqual([]);
  });

  test("S04.48 counts under the squad rules the draft started under, not a later change", async () => {
    await needing({ goalkeeper: 1 });
    await start();
    await needing({ goalkeeper: 2, defence: 1 });
    expect(await stillNeed()).toEqual([{ area: "goalkeeper", count: 1 }]);
  });

  test("S04.83 what his eleven lacks is sent from his first pick, before the minimums are met, for an attacking midfielder's panel", async () => {
    await needing({ defence: 2 });
    await start();
    await pick(ANN, BACK.playerId);
    const { stillNeed: areas, stillNeedForEleven } = await board(ANN);
    expect(areas).toEqual([{ area: "defence", count: 1 }]);
    expect(stillNeedForEleven).toEqual(expect.arrayContaining([expect.objectContaining({ position: "CM" })]));
  });

  test("S04.48 a classic league keeps the minimums alone", async () => {
    await needing({ goalkeeper: 1 }, { classic: true });
    await start();
    expect(await board(ANN)).toMatchObject({ stillNeedForEleven: [] });
  });

  test("S04.76 once every minimum is met, it names what his squad lacks for eleven in the league's formations", async () => {
    await needing({ defence: 2 });
    await start();
    await pick(ANN, BACK.playerId);
    await pick(BOB, SPARES[0].playerId);
    await pick(BOB, SPARES[1].playerId);
    await pick(ANN, OTHER_BACK.playerId);
    const { presets } = (await t.run((ctx) => latestRules(ctx, leagueId)));
    const { stillNeed: areas, stillNeedForEleven } = await board(ANN);
    expect(areas).toEqual([]);
    expect(stillNeedForEleven).toEqual(positionsShort([{ positions: ["CB"] }, { positions: ["CB"] }], presets.map(({ cells }) => cells)));
    expect(stillNeedForEleven.reduce((total, { count }) => total + count, 0)).toBe(9);
  });

  test("S04.76 none in a classic league", async () => {
    // No minimums, so a league with formations would name all eleven.
    await needing({});
    await start();
    expect(await board(ANN)).toMatchObject({ stillNeed: [], stillNeedForEleven: expect.arrayContaining([{ position: "GK", count: 1 }]) });
    await needing({}, { classic: true });
    expect((await board(ANN)).stillNeedForEleven).toEqual([]);
  });
});
