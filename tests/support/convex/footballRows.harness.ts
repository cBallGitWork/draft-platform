// The football rows the Convex tests hold: clubs, players with the positions set for them, a player
// who has left the Premier League, and a whole match record, written once here so a new required field on clubs, players,
// playerPositions or playerMatchStats is added in one place, not in each test. Only a positions
// test, whose row's starts, approvals or PL label are what it tests, writes that row in full.

import type { WithoutSystemFields } from "convex/server";
import type { Infer } from "convex/values";
import { internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import type { ActionCtx, MutationCtx } from "../../../convex/_generated/server";
import { syncFixtures, syncTable } from "../../../convex/football/matches/droppedRows";
import { fixtureRecord, playerRecord } from "../../../convex/schema";
import type { TestConvex } from "./test.harness";
import { recordGameweekStarts } from "../../../convex/gameweeks/gameweekStarts";
import { heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import type { Position } from "../../../convex/positions/positionTables";
import { lineOfPosition } from "../../../convex/positions/lines";
import { inPremierLeague, PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import type { Line } from "../../../convex/shared/lineNames";
import { seasonStartYear } from "../../../convex/shared/time";

export type Club = WithoutSystemFields<Doc<"clubs">>;

/** A held club's, player's or match's own id, whichever of the three the row is. A player's row
 *  names his club too, so his own id is looked for first. */
export type NamedRow = { playerId: number } | { fixtureId: number } | { clubId: number };
export const rowIdOf = (row: NamedRow): number => ("playerId" in row ? row.playerId : "fixtureId" in row ? row.fixtureId : row.clubId);

/** How many gameweeks the tests' Premier League season holds. The app reads a season's count from
 *  its gameweek rows (seasonGameweeks.ts's `seasonGameweekCount`; #1618), never a constant. */
export const PL_GAMEWEEKS = 38;

/** One of the Premier League's rounds held, a gameweek of the season held, or, with none held, of
 *  the clock's: `round` says otherwise. Its feed deadline is read by no league, so it is left at 0. */
export const insertRound = async (ctx: MutationCtx, round: Partial<WithoutSystemFields<Doc<"rounds">>> & { number: number }) => {
  const season = round.season ?? (await heldGameweeksSeason(ctx)) ?? seasonStartYear(Date.now());
  await ctx.db.insert("rounds", { competition: PREMIER_LEAGUE, deadline: 0, ...round, season });
};

/** The season's gameweek rows, 1 to `count`, as the football sync holds them, for a test that holds
 *  only a few matches: the season has however many gameweeks it holds (#1618). Their FPL deadlines
 *  are feed data no league reads, so they are left at 0. */
export const insertSeasonGameweeks = async (ctx: MutationCtx, count = PL_GAMEWEEKS) => {
  for (let number = 1; number <= count; number += 1) await insertRound(ctx, { number });
};

export const ARSENAL: Club = { clubId: 3, name: "Arsenal", shortName: "ARS" };
export const CHELSEA: Club = { clubId: 8, name: "Chelsea", shortName: "CHE" };
export const COVENTRY: Club = { clubId: 9, name: "Coventry", shortName: "COV" };

/** A player as a test holds him: his players row, and the positions set for him. */
export type HeldPlayer = WithoutSystemFields<Doc<"players">> & { positions: Position[] };

// The named players the tests hold, one row and one code each. A test that needs him in another
// position spreads his row, `{ ...RICE, positions: ["CM", "CB"] }`, and keeps his code.
export const SAKA: HeldPlayer = { playerId: 1001, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL.clubId, positions: ["W"] };
export const RICE: HeldPlayer = { playerId: 1002, name: "Rice", fullName: "Declan Rice", clubId: ARSENAL.clubId, positions: ["CDM"] };
export const ODEGAARD: HeldPlayer = { playerId: 1003, name: "Ødegaard", fullName: "Martin Ødegaard", clubId: ARSENAL.clubId, positions: ["CAM"] };
export const PALMER: HeldPlayer = { playerId: 1004, name: "Palmer", fullName: "Cole Palmer", clubId: CHELSEA.clubId, positions: ["CAM"] };

export const insertClubs = async (ctx: MutationCtx, clubs: readonly Club[]) => {
  for (const club of clubs) await ctx.db.insert("clubs", club);
};

/** A player's positions as the admin set them, with no starts counted, for a test whose players
 *  row is written already or not needed. */
export const insertSetPositions = (ctx: MutationCtx, code: number, positions: Position[]) =>
  ctx.db.insert("playerPositions", { playerId: code, starts: [], approved: [], set: positions, removed: [] });

/** In a classic league (spec/22), each held player's line as the admin sets it (`S22.7`): the line
 *  of the first position he was set at, or the one `lines` gives him. */
export const setLines = async (ctx: MutationCtx, lines: ReadonlyMap<number, Line> = new Map()) => {
  for (const row of await ctx.db.query("playerPositions").collect()) {
    await ctx.db.patch("playerPositions", row._id, { line: lines.get(row.playerId) ?? lineOfPosition(row.set[0]) });
  }
};

/** Each player's row only, with no positions set, for a test whose reads never ask them. */
export const insertPlayerRows = async (ctx: MutationCtx, players: readonly HeldPlayer[]) => {
  for (const { positions: _, ...player } of players) await ctx.db.insert("players", player);
};

/** Each player's row, and his positions as the admin set them, with no starts counted. */
export const insertPlayers = async (ctx: MutationCtx, players: readonly HeldPlayer[]) => {
  for (const { positions, ...player } of players) {
    await ctx.db.insert("players", player);
    await insertSetPositions(ctx, player.playerId, positions);
  }
};

/** A player's row as a test writes it, before he leaves the Premier League. */
export type PlayerRow = Omit<WithoutSystemFields<Doc<"players">>, "droppedAt">;

/** A code the football sync holds no player for (#323). */
export const UNHELD = 9999;

/** A match the match-stats sync read at full time and locked, all at `at`. */
export const insertLockedStatus = (ctx: MutationCtx, fixtureId: number, at: number) =>
  ctx.db.insert("matchStatsStatus", { fixtureId, state: "locked", fullTimeAt: at, lockedAt: at, lastReadAt: at });

/** Every gameweek the held matches kick off by `now` is recorded as begun, as the football sync does. */
export const insertGameweekStarts = async (ctx: MutationCtx, now: number) => {
  await recordGameweekStarts(ctx, (await ctx.db.query("fixtures").collect()).filter(inPremierLeague), now);
};

/** A player who has left the Premier League: a players row only, no positions. */
export const GONE: PlayerRow = { playerId: 2001, name: "Gone", fullName: "Long Gone", clubId: ARSENAL.clubId };

/** `player`'s row, dropped at `droppedAt`, with no playerPositions row: positions are only set for
 *  someone still in the league. */
export const insertDroppedPlayer = async (ctx: MutationCtx, player: PlayerRow, droppedAt: number) => {
  await ctx.db.insert("players", { ...player, droppedAt });
};

/** The season the tests' matches are played in, by the year it starts, unless a test says. */
export const TESTS_SEASON = 2026;

/** One six-hourly read of the Premier League's men or matches, written as the sync writes it
 *  (`syncTable`, #4730): every one held and not marked gone sent as held, but those coded in `leftOut`. */
export async function readLeavingOut(t: TestConvex, table: "players" | "fixtures", leftOut: readonly number[]) {
  const record = table === "players" ? playerRecord : fixtureRecord;
  const rows = await t.run(async (ctx) =>
    (await ctx.db.query(table).collect())
      .filter((row) => row.droppedAt === undefined && inPremierLeague(row) && !leftOut.includes(rowIdOf(row)))
      .map((row) => Object.fromEntries(Object.keys(record.fields).filter((field) => field in row).map((field) => [field, row[field as keyof typeof row]]))),
  );
  const ctx = { runMutation: t.mutation } as unknown as ActionCtx;
  const run = { competition: PREMIER_LEAGUE, ranAt: Date.now() };
  // Each row holds its record's fields alone, as held.
  if (table === "fixtures") return await syncFixtures(ctx, rows as unknown as Infer<typeof fixtureRecord>[], run);
  return await syncTable(ctx, "players", internal.football.matches.footballRows.upsertPlayers, rows as unknown as Infer<typeof playerRecord>[], run);
}

/** A Premier League match record that has arrived, of a player who started and played, in
 *  TESTS_SEASON, unless `parts` says. */
export const completeRecord = (
  playerId: number,
  fixtureId: number,
  stats: Record<string, number>,
  parts: { started?: boolean; played?: boolean | null; arrived?: boolean; season?: number } = {},
) => ({
  playerId,
  fixtureId,
  started: parts.started ?? true,
  played: parts.played === undefined ? true : parts.played,
  arrived: parts.arrived ?? true,
  stats,
  state: "complete" as const,
  competition: PREMIER_LEAGUE,
  season: parts.season ?? TESTS_SEASON,
});

/** A player's Premier League points in a season, summed at each position and, given, each line. */
export const insertSeasonPoints = (ctx: MutationCtx, season: number, playerId: number, points: Record<string, number>, lines?: Record<string, number>) =>
  ctx.db.insert("playerSeasonPoints", { competition: PREMIER_LEAGUE, season, playerId, points, ...(lines && { lines }) });
