import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { refusals } from "../../../convex/shared/leagueAccess";
import { squadNumberRefusals } from "../../../convex/squads/squadNumbers";
import { deletes } from "../../support/convex/leagueDeletion.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { tacticsOf, teamSquadOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { COMMISSIONER, actingAs, addManagers, type TestConvex, ANN, BOB, EVE, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, insertClubs } from "../../support/convex/footballRows.harness";
import { RICE, SAKA } from "../../support/convex/lineupSquad.harness";

// Squad numbers (#13, spec/05 Squad numbers; Craig, 26 Oct 2026): a manager numbers his own
// players, 1 to 99, two alike if he likes, and a player who moves starts afresh.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let bobsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
  // A season to come, so the pitch has a gameweek to set (#1618).
  await holdGameweeks(t, { next: 1 });
  [annsTeam, bobsTeam] = await addManagers(t, leagueId, [ANN, BOB]);
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    for (const [code, name] of [[SAKA, "Saka"], [RICE, "Rice"]] as const) await ctx.db.insert("players", { playerId: code, name, fullName: name, clubId: ARSENAL.clubId });
  });
  const commissioner = await actingAs(t, COMMISSIONER);
  for (const playerId of [SAKA, RICE]) await commissioner.mutation(api.squads.squads.assign, { leagueId, playerId, teamId: annsTeam });
});

const setAs = async (email: string, playerId: number, number: number | null) =>
  (await actingAs(t, email)).mutation(api.squads.squadNumbers.set, { leagueId, playerId, number });
const numberOf = (playerId: number) =>
  t.run(async (ctx) =>
    (await ctx.db.query("squadPlayers").withIndex("by_leagueId_and_playerId", (q) => q.eq("leagueId", leagueId).eq("playerId", playerId)).unique())?.number ?? null,
  );

describe("a manager numbers his players", () => {
  test("#13 Done: his number holds, and his Squad tab and the pitch both read it", async () => {
    await setAs(ANN, SAKA, 7);
    const ann = await actingAs(t, ANN);
    const squad = await teamSquadOf(ann, leagueId);
    expect(squad.players.map(({ playerId, number }) => [playerId, number])).toEqual(expect.arrayContaining([[SAKA, 7], [RICE, null]]));
    const tactics = await tacticsOf(ann, leagueId);
    expect(tactics.kind === "open" && tactics.squad.find((each) => each.playerId === SAKA)?.number).toBe(7);
  });

  test("two of his players may wear the same number, and null takes one away", async () => {
    await setAs(ANN, SAKA, 7);
    await setAs(ANN, RICE, 7);
    expect([await numberOf(SAKA), await numberOf(RICE)]).toEqual([7, 7]);
    await setAs(ANN, SAKA, null);
    expect(await numberOf(SAKA)).toBeNull();
  });

  test("any whole number from 1 to 99, and nothing else", async () => {
    await setAs(ANN, SAKA, 1);
    await setAs(ANN, SAKA, 99);
    for (const number of [0, 100, 7.5, -3, Number.NaN]) await expectRefused(setAs(ANN, SAKA, number), squadNumberRefusals.outOfRange);
    expect(await numberOf(SAKA)).toBe(99);
  });
});

describe("only his own", () => {
  test("another manager can't number his players, and someone with no team can't number any", async () => {
    await expectRefused(setAs(BOB, SAKA, 9), squadNumberRefusals.notInSquad);
    await expectRefused(setAs(EVE, SAKA, 9), refusals.runsNoTeam);
    await expectRefused(setAs(COMMISSIONER, SAKA, 9), refusals.runsNoTeam);
    expect(await numberOf(SAKA)).toBeNull();
  });

  test("nothing is numbered in a league being deleted", async () => {
    await deletes(t, COMMISSIONER, leagueId);
    await expectRefused(setAs(ANN, SAKA, 9), refusals.beingDeleted);
    expect(await numberOf(SAKA)).toBeNull();
  });

  test("a free agent is no one's to number", async () => {
    await t.run((ctx) => ctx.db.insert("players", { playerId: 3000, name: "Free", fullName: "Free", clubId: ARSENAL.clubId }));
    await expectRefused(setAs(ANN, 3000, 9), squadNumberRefusals.notInSquad);
  });
});

describe("a player who moves starts afresh (Craig, 26 Oct 2026)", () => {
  test("moved to another team, he wears none of his old team's", async () => {
    await setAs(ANN, SAKA, 7);
    await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.move, { leagueId, playerId: SAKA, teamId: bobsTeam });
    expect(await numberOf(SAKA)).toBeNull();
  });

  test("released and assigned again, he wears none of his old team's", async () => {
    await setAs(ANN, SAKA, 7);
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.squads.squads.release, { leagueId, playerId: SAKA });
    await commissioner.mutation(api.squads.squads.assign, { leagueId, playerId: SAKA, teamId: annsTeam });
    expect(await numberOf(SAKA)).toBeNull();
  });
});

describe("his shirt wears his club's number until his manager gives one (Craig, 5 Nov 2026)", () => {
  /** The six-hourly read's players as it stores them, each with his club's number, null for none sent. */
  const clubLists = (men: { playerId: number; number: number | null; clubId?: number }[]) =>
    t.mutation(internal.football.matches.footballRows.upsertPlayers, {
      competition: PREMIER_LEAGUE,
      rows: men.map(({ playerId, number, clubId = ARSENAL.clubId }) => ({ playerId, name: `${playerId}`, fullName: `${playerId}`, clubId, ...(number !== null && { clubNumber: number }) })),
    });
  /** A player's shirt on Ann's Squad tab, checked against her pitch, which always agrees. */
  const shirtOf = async (playerId: number) => {
    const ann = await actingAs(t, ANN);
    const squad = await teamSquadOf(ann, leagueId);
    const tactics = await tacticsOf(ann, leagueId);
    const onSquadTab = squad.players.find((each) => each.playerId === playerId)?.number;
    expect(tactics.kind === "open" && tactics.squad.find((each) => each.playerId === playerId)?.number).toBe(onSquadTab);
    return onSquadTab;
  };

  test("#13 Done: a new team shows real club numbers, and his manager's change shows instead", async () => {
    await clubLists([{ playerId: SAKA, number: 7 }]);
    expect(await shirtOf(SAKA)).toBe(7);
    await setAs(ANN, SAKA, 10);
    expect(await shirtOf(SAKA)).toBe(10);
  });

  test("an emptied number goes back to his club's", async () => {
    await clubLists([{ playerId: SAKA, number: 7 }]);
    await setAs(ANN, SAKA, 10);
    await setAs(ANN, SAKA, null);
    expect(await shirtOf(SAKA)).toBe(7);
  });

  test("his club changing his number, or a move to another club, changes an untouched one and keeps his manager's", async () => {
    await clubLists([{ playerId: SAKA, number: 32 }, { playerId: RICE, number: 41 }]);
    await setAs(ANN, RICE, 4);
    expect(await clubLists([{ playerId: SAKA, number: 9 }, { playerId: RICE, number: 20 }])).toMatchObject({ updated: 2 });
    expect([await shirtOf(SAKA), await shirtOf(RICE)]).toEqual([9, 4]);
  });

  test("S05.68: a move to another club gives him its number, or a blank shirt until it has one for him", async () => {
    await t.run((ctx) => insertClubs(ctx, [CHELSEA]));
    await clubLists([{ playerId: SAKA, number: 7 }, { playerId: RICE, number: 41 }]);
    await clubLists([{ playerId: SAKA, number: 11, clubId: CHELSEA.clubId }, { playerId: RICE, number: null, clubId: CHELSEA.clubId }]);
    expect([await shirtOf(SAKA), await shirtOf(RICE)]).toEqual([11, null]);
  });

  test("a signing his club hasn't numbered is blank, then fills in by itself", async () => {
    expect(await shirtOf(SAKA)).toBeNull();
    await clubLists([{ playerId: SAKA, number: null }]);
    expect(await shirtOf(SAKA)).toBeNull();
    await clubLists([{ playerId: SAKA, number: 7 }]);
    expect(await shirtOf(SAKA)).toBe(7);
    // A number his club takes away leaves him blank again.
    await clubLists([{ playerId: SAKA, number: null }]);
    expect(await shirtOf(SAKA)).toBeNull();
  });

  test("a club number already held changes nothing", async () => {
    await clubLists([{ playerId: SAKA, number: 7 }, { playerId: RICE, number: null }]);
    expect(await clubLists([{ playerId: SAKA, number: 7 }, { playerId: RICE, number: null }])).toMatchObject({ updated: 0 });
  });
});
