// The draft queue and do-not-draft list tests' shared setup (#1092, #1137): a league with Ann's
// and Bob's teams, three players and one gone, and each list's mutations as one person.

import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { afterPlayersDropped } from "../../../convex/football/matches/afterFootballSync";
import { pendingJobs } from "./test.harness";
import { actingAs, type TestConvex, ANN, BOB, freshLeague } from "./leagues.harness";
import { ARSENAL, CHELSEA, GONE, ODEGAARD, PALMER, SAKA, insertClubs, insertDroppedPlayer, insertPlayers, insertSetPositions } from "./footballRows.harness";

/** A league for 4 with Ann's and Bob's teams, in that order, Gone, and Saka, Palmer and Ødegaard,
 *  each with his position, as only one with a position can be queued (S04.34). */
export async function listsLeague(): Promise<{ t: TestConvex; leagueId: Id<"leagues">; teams: Id<"teams">[] }> {
  const { t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] });
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, PALMER, ODEGAARD]);
    await insertDroppedPlayer(ctx, GONE, Date.now());
  });
  return { t, leagueId, teams };
}

/** `email`'s list mutations and reads in `leagueId`. */
export async function listsAs(t: TestConvex, leagueId: Id<"leagues">, email: string) {
  const person = await actingAs(t, email);
  return {
    queue: (playerId: number) => person.mutation(api.draft.draftLists.add, { leagueId, playerId, list: "queue" }),
    rule: (playerId: number) => person.mutation(api.draft.draftLists.add, { leagueId, playerId, list: "doNotDraft" }),
    unqueue: (playerId: number) => person.mutation(api.draft.draftLists.remove, { leagueId, playerId, list: "queue" }),
    unrule: (playerId: number) => person.mutation(api.draft.draftLists.remove, { leagueId, playerId, list: "doNotDraft" }),
    move: (playerId: number, place: number) => person.mutation(api.draft.draftLists.move, { leagueId, playerId, place }),
    mine: () => person.query(api.draft.draftLists.mine, { leagueId }),
    shortlist: (playerId: number) => person.mutation(api.scouting.shortlist.add, { leagueId, playerId }),
    queueFromShortlist: (playerId: number) => person.mutation(api.draft.draftLists.addFromShortlist, { leagueId, playerId }),
    queueShortlist: () => person.mutation(api.draft.draftLists.addShortlist, { leagueId }),
  };
}

/** `email`'s queue and do-not-draft list in `leagueId`, by name; null for one who runs no team. */
export async function namesOn(t: TestConvex, leagueId: Id<"leagues">, email: string) {
  const lists = await (await listsAs(t, leagueId, email)).mine();
  return lists && { queue: lists.queue.map(({ name }) => name), doNotDraft: lists.doNotDraft.map(({ name }) => name) };
}

/** Marks the player with `code` as gone from the Premier League. */
export const playerLeaves = (t: TestConvex, code: number) =>
  t.run(async (ctx) => {
    const player = await ctx.db
      .query("players")
      .withIndex("by_playerId", (q) => q.eq("playerId", code))
      .unique();
    await ctx.db.patch("players", player!._id, { droppedAt: Date.now() });
  });

/** The football sync stops sending the player with `code`, sold abroad say: he is marked gone as
 *  `playerLeaves` marks him, what follows a sync's drop runs (afterFootballSync.ts), and each
 *  league's share of it runs as the scheduler runs it (#2200). */
export async function playerSoldAbroad(t: TestConvex, code: number): Promise<void> {
  await playerLeaves(t, code);
  await t.run((ctx) => afterPlayersDropped(ctx, [code]));
  await playersLeftInRun(t);
}

/** Each league's share of the players a sync marked gone, as the scheduler runs it. */
export async function playersLeftInRun(t: TestConvex): Promise<void> {
  for (const job of await pendingJobs(t, internal.football.matches.afterFootballSync.playersLeftIn)) {
    await t.mutation(internal.football.matches.afterFootballSync.playersLeftIn, job.args[0] as { leagueId: Id<"leagues">; playerIds: number[] });
  }
}

/** Writes `count` central midfielders, codes 1 up, named "Player <code>", and returns their codes. */
export async function manyPlayers(t: TestConvex, count: number): Promise<number[]> {
  const codes = Array.from({ length: count }, (_, index) => index + 1);
  await t.run(async (ctx) => {
    for (const code of codes) {
      await ctx.db.insert("players", { playerId: code, name: `Player ${code}`, fullName: `Player ${code}`, clubId: ARSENAL.clubId });
      await insertSetPositions(ctx, code, ["CM"]);
    }
  });
  return codes;
}
