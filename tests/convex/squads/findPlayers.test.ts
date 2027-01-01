import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { COMMISSIONER, actingAs, addManager, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, freshLeague, TEAM_1 } from "../../support/convex/leagues.harness";
import { ARSENAL, GONE, ODEGAARD, SAKA, insertClubs, insertDroppedPlayer, insertPlayerRows } from "../../support/convex/footballRows.harness";
import { nameOf, squadMoves } from "../../support/convex/lineupSquad.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { ANNS_FIRST_DROP, noDraft, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// The commissioner's player search on the squads screen (spec/15 Assigning players, S15.20):
// squads.findPlayers, by short or full name, folded to plain letters, best match first.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayerRows(ctx, [SAKA, ODEGAARD]);
    await insertDroppedPlayer(ctx, GONE, Date.now());
  });
});

/** The commissioner's moves and search box. */
const searcher = async () => {
  const person = await actingAs(t, COMMISSIONER);
  return {
    ...(await squadMoves(t, leagueId, COMMISSIONER)),
    find: (text: string) => person.query(api.squads.squads.findPlayers, { leagueId, text }),
  };
};

describe("finding a player", () => {
  test("by name, with his team in this league, never one who has left", async () => {
    const commissioner = await searcher();
    await commissioner.assign(SAKA.code, teams[0]);
    expect(await commissioner.find("Saka")).toEqual([{ code: SAKA.code, name: "Saka", fullName: "Bukayo Saka", teamName: teamNumbered(1), released: false }]);
    expect(await commissioner.find("Gone")).toEqual([]);
    expect(await commissioner.find("  ")).toEqual([]);
  });

  test("S15.20 by his name folded to plain letters, short or full: Ødegaard is found by 'Odegaard', 'odeg' and 'Ødegaard'", async () => {
    const commissioner = await searcher();
    for (const text of ["Odegaard", "odeg", "Ødegaard", "Martin Odegaard"]) {
      expect((await commissioner.find(text)).map((player) => player.code)).toEqual([ODEGAARD.code]);
    }
  });

  test("S15.20 by the start of each word typed, whatever the hyphen or apostrophe: 'Dewsbury Hall' and O’Brien are found (#4508)", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("players", { code: 5101, name: "Dewsbury-Hall", fullName: "Kiernan Dewsbury-Hall", clubCode: ARSENAL.code });
      await ctx.db.insert("players", { code: 5102, name: "O'Brien", fullName: "Jake O'Brien", clubCode: ARSENAL.code });
    });
    const commissioner = await searcher();
    const found = async (text: string) => (await commissioner.find(text)).map((player) => player.code);
    for (const text of ["Dewsbury Hall", "Dewsbury-Hall", "Kiernan Hall"]) expect(await found(text)).toEqual([5101]);
    for (const text of ["O'Brien", "O’Brien"]) expect(await found(text)).toEqual([5102]);
  });

  test("S15.20 the best 20 matches, a whole name first, then a name starting so: 'Son' finds Son behind 21 Jasons", async () => {
    await t.run(async (ctx) => {
      for (let n = 0; n < 21; n += 1) await ctx.db.insert("players", { code: 5200 + n, name: "Jason", fullName: `Jason Number${n}`, clubCode: ARSENAL.code });
      await ctx.db.insert("players", { code: 5300, name: "Sonny", fullName: "Sonny Smith", clubCode: ARSENAL.code });
      await ctx.db.insert("players", { code: 5301, name: "Son", fullName: "Heung-min Son", clubCode: ARSENAL.code });
    });
    const found = (await (await searcher()).find("Son")).map((player) => player.code);
    expect(found).toHaveLength(20);
    expect(found.slice(0, 2)).toEqual([5301, 5300]);
  });

  test("a squad row naming a team outside the league is an error, never a free agent", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another league");
    const outsider = await addManager(t, otherLeague, ANN);
    await t.run(async (ctx) => {
      await ctx.db.insert("squadPlayers", { leagueId, teamId: outsider, playerCode: SAKA.code });
    });
    await expect((await searcher()).find("Saka")).rejects.toThrow(`player ${SAKA.code} is owned by team ${outsider}, which isn't in league ${leagueId}`);
  });

  test("those who have left never crowd out one still here", async () => {
    await t.run(async (ctx) => {
      for (let i = 0; i < 30; i += 1) {
        await ctx.db.insert("players", { code: 3000 + i, name: "Smith", fullName: `Gone Smith ${i}`, clubCode: ARSENAL.code, droppedAt: Date.now() });
      }
      await ctx.db.insert("players", { code: 4000, name: "Smith", fullName: "Here Smith", clubCode: ARSENAL.code });
    });
    expect((await (await searcher()).find("Smith")).map((player) => player.code)).toEqual([4000]);
  });
});

describe("S15.21: a man the commissioner releases", () => {
  const RELEASED = ANNS_FIRST_DROP;
  let w: WaiverLeague;
  beforeEach(async () => {
    w = await waiverLeague();
  });
  const commissioner = () => actingAs(w.t, COMMISSIONER);
  const release = async () => (await commissioner()).mutation(api.squads.squads.release, { leagueId: w.leagueId, playerCode: RELEASED });
  const found = async () => (await (await commissioner()).query(api.squads.squads.findPlayers, { leagueId: w.leagueId, text: nameOf(RELEASED) })).find(({ code }) => code === RELEASED);

  test("S15.20 on a team reads as on that team, never released", async () => {
    expect(await found()).toMatchObject({ teamName: TEAM_1, released: false });
  });

  test("released after the draft comes back as up for bids, never a free agent", async () => {
    await release();
    expect(await found()).toMatchObject({ teamName: null, released: true });
  });

  test("S15.19 released before the draft comes back free, not up for bids", async () => {
    await noDraft(w.t, w.leagueId);
    await release();
    expect(await found()).toMatchObject({ teamName: null, released: false });
  });
});
