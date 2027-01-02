import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lostPlayerName } from "../../../convex/football/clubs/players";
import { LOST_FROM_DATA } from "../../../convex/squads/squadPlace";
import { actingAs, ANN, BOB, COMMISSIONER, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, insertClubs, UNHELD } from "../../support/convex/footballRows.harness";
import { RICE, SAKA, squadMoves } from "../../support/convex/lineupSquad.harness";
import { pendingJobs } from "../../support/convex/test.harness";

// A squad player the football data no longer holds at all (S15.22): one line in the league's
// history, on News and his team's Transactions, written by the check after a football sync, once
// per team and player, and no letter.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annTeam] } = await freshLeague({ managers: [ANN, BOB] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await ctx.db.insert("players", { playerId: SAKA, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL.clubId });
    await ctx.db.insert("players", { playerId: RICE, name: "Rice", fullName: "Declan Rice", clubId: ARSENAL.clubId });
    // On the team with no squad move naming him.
    await ctx.db.insert("squadPlayers", { leagueId, teamId: annTeam, playerId: UNHELD });
  });
  const commissioner = await squadMoves(t, leagueId, COMMISSIONER);
  await commissioner.assign(SAKA, annTeam);
  await commissioner.assign(RICE, annTeam);
});

const check = () => t.mutation(internal.squads.lostPlayers.lineLostPlayersIn, { leagueId });
const lose = (code: number) => t.run(async (ctx) => ctx.db.delete("players", (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!._id));
const lines = () =>
  t.run(async (ctx) =>
    (await ctx.db.query("leagueEvents").collect()).flatMap(({ event }) => (event.kind === LOST_FROM_DATA ? [[event.playerId, event.playerName, event.teamId]] : [])),
  );
const letters = () => t.run(async (ctx) => (await ctx.db.query("letters").collect()).length);

test("S15.22: each squad player the football data has lost gets one line, by the name a squad move last gave him, else by number", async () => {
  await lose(SAKA);
  await check();
  expect((await lines()).toSorted(([one], [other]) => Number(one) - Number(other))).toEqual([
    [SAKA, "Saka", annTeam],
    [UNHELD, lostPlayerName(UNHELD), annTeam],
  ]);
});

test("S15.22: the line is written once, however often the check runs or a page is read", async () => {
  await lose(SAKA);
  await check();
  const ann = await actingAs(t, ANN);
  await ann.query(api.squads.teamTransactions.ofMyTeam, { leagueId });
  await ann.query(api.home.leagueNews.ofLeague, { leagueId, before: null, teamId: null, kind: null });
  await check();
  expect(await lines()).toHaveLength(2);
});

test("S15.22: his return writes nothing, and losing him again writes no second line", async () => {
  await lose(SAKA);
  await check();
  await t.run((ctx) => ctx.db.insert("players", { playerId: SAKA, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL.clubId }));
  await check();
  await lose(SAKA);
  await check();
  expect((await lines()).filter(([code]) => code === SAKA)).toHaveLength(1);
});

test("S15.22: a player the data still holds gets no line", async () => {
  await check();
  expect((await lines()).map(([code]) => code)).toEqual([UNHELD]);
});

test("S15.22: the line files no Mail letter", async () => {
  const before = await letters();
  await lose(SAKA);
  await check();
  expect(await letters()).toBe(before);
});

test("S15.22: the line shows on the league's News and on his team's Transactions, and he stays on the team", async () => {
  await lose(SAKA);
  await check();
  const ann = await actingAs(t, ANN);
  const news = await ann.query(api.home.leagueNews.ofLeague, { leagueId, before: null, teamId: null, kind: LOST_FROM_DATA });
  expect(news.moves.map((move) => move.kind !== "tradeMade" && [move.teamId, move.left?.playerName])).toEqual(
    expect.arrayContaining([
      [annTeam, "Saka"],
      [annTeam, lostPlayerName(UNHELD)],
    ]),
  );
  const { transactions } = await ann.query(api.squads.teamTransactions.ofMyTeam, { leagueId });
  expect(transactions.filter(({ kind }) => kind === "lostFromData")).toHaveLength(2);
  const held = await t.run(async (ctx) => (await ctx.db.query("squadPlayers").collect()).map(({ playerId }) => playerId));
  expect(held).toContain(SAKA);
});

test("S15.22: after a Premier League sync every open league is checked, each in its own transaction", async () => {
  await t.mutation(internal.football.matches.afterFootballSync.afterPlayersSynced, {});
  expect((await pendingJobs(t, internal.squads.lostPlayers.lineLostPlayersIn)).map(({ args }) => args[0])).toEqual([{ leagueId }]);
});
