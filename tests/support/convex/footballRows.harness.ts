// The football rows the Convex tests hold: clubs, players with the positions set for them, a player
// who has left the Premier League, and a whole match record, written once here so a new required field on clubs, players,
// playerPositions or playerMatchStats is added in one place, not in each test. Only a positions
// test, whose row's starts, approvals or PL label are what it tests, writes that row in full.

import type { WithoutSystemFields } from "convex/server";
import type { Doc } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import { heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import type { Position } from "../../../convex/positions/positionTables";
import { lineOfPosition } from "../../../convex/positions/lines";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import type { Line } from "../../../convex/shared/lineNames";
import { seasonStartYear } from "../../../convex/shared/time";

export type Club = WithoutSystemFields<Doc<"clubs">>;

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

export const ARSENAL: Club = { code: 3, name: "Arsenal", shortName: "ARS" };
export const CHELSEA: Club = { code: 8, name: "Chelsea", shortName: "CHE" };
export const COVENTRY: Club = { code: 9, name: "Coventry", shortName: "COV" };

/** A player as a test holds him: his players row, and the positions set for him. */
export type HeldPlayer = WithoutSystemFields<Doc<"players">> & { positions: Position[] };

// The named players the tests hold, one row and one code each. A test that needs him in another
// position spreads his row, `{ ...RICE, positions: ["CM", "CB"] }`, and keeps his code.
export const SAKA: HeldPlayer = { code: 1001, name: "Saka", fullName: "Bukayo Saka", clubCode: ARSENAL.code, positions: ["W"] };
export const RICE: HeldPlayer = { code: 1002, name: "Rice", fullName: "Declan Rice", clubCode: ARSENAL.code, positions: ["CDM"] };
export const ODEGAARD: HeldPlayer = { code: 1003, name: "Ødegaard", fullName: "Martin Ødegaard", clubCode: ARSENAL.code, positions: ["CAM"] };
export const PALMER: HeldPlayer = { code: 1004, name: "Palmer", fullName: "Cole Palmer", clubCode: CHELSEA.code, positions: ["CAM"] };

export const insertClubs = async (ctx: MutationCtx, clubs: readonly Club[]) => {
  for (const club of clubs) await ctx.db.insert("clubs", club);
};

/** A player's positions as the admin set them, with no starts counted, for a test whose players
 *  row is written already or not needed. */
export const insertSetPositions = (ctx: MutationCtx, code: number, positions: Position[]) =>
  ctx.db.insert("playerPositions", { code, starts: [], approved: [], set: positions, removed: [] });

/** In a classic league (spec/22), each held player's line as the admin sets it (`S22.7`): the line
 *  of the first position he was set at, or the one `lines` gives him. */
export const setLines = async (ctx: MutationCtx, lines: ReadonlyMap<number, Line> = new Map()) => {
  for (const row of await ctx.db.query("playerPositions").collect()) {
    await ctx.db.patch("playerPositions", row._id, { line: lines.get(row.code) ?? lineOfPosition(row.set[0]) });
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
    await insertSetPositions(ctx, player.code, positions);
  }
};

/** A player's row as a test writes it, before he leaves the Premier League. */
export type PlayerRow = Omit<WithoutSystemFields<Doc<"players">>, "droppedAt">;

/** A code the football sync holds no player for (#323). */
export const UNHELD = 9999;

/** A match the match-stats sync read at full time and locked, all at `at`. */
export const insertLockedStatus = (ctx: MutationCtx, fixtureCode: number, at: number) =>
  ctx.db.insert("matchStatsStatus", { fixtureCode, state: "locked", fullTimeAt: at, lockedAt: at, lastReadAt: at });

/** A player who has left the Premier League: a players row only, no positions. */
export const GONE: PlayerRow = { code: 2001, name: "Gone", fullName: "Long Gone", clubCode: ARSENAL.code };

/** `player`'s row, dropped at `droppedAt`, with no playerPositions row: positions are only set for
 *  someone still in the league. */
export const insertDroppedPlayer = async (ctx: MutationCtx, player: PlayerRow, droppedAt: number) => {
  await ctx.db.insert("players", { ...player, droppedAt });
};

/** A test player's Sportmonks id: his FPL code shifted, so a file naming him by code reads as no one. */
export const sportmonksIdOf = (player: Pick<PlayerRow, "code">) => player.code + 500_000;

/** Each player's link from his Sportmonks id (`sportmonksIdOf`) to his FPL code, as the link run
 *  makes it (#1421). */
export const insertPlayerLinks = (ctx: MutationCtx, players: readonly Pick<PlayerRow, "code">[]) => insertLinks(ctx, "player", players);

/** Each club's link from its Sportmonks id (`sportmonksIdOf`, shifted as a man's is) to its FPL code. */
export const insertClubLinks = (ctx: MutationCtx, clubs: readonly { code: number }[]) => insertLinks(ctx, "club", clubs);

/** Each match's link from its Sportmonks id (`sportmonksIdOf`, shifted as a man's is) to its FPL code. */
export const insertMatchLinks = (ctx: MutationCtx, matches: readonly { code: number }[]) => insertLinks(ctx, "match", matches);

async function insertLinks(ctx: MutationCtx, kind: "club" | "player" | "match", rows: readonly { code: number }[]) {
  for (const { code } of rows) {
    await ctx.db.insert("sportmonksFplLinks", { kind, code: sportmonksIdOf({ code }), fplCode: code, candidates: [], since: 0 });
  }
}

/** A match record both feeds' parts are in, of a player who started and played, unless `parts` says. */
export const completeRecord = (
  playerCode: number,
  fixtureCode: number,
  stats: Record<string, number>,
  parts: { started?: boolean; played?: boolean | null; pl?: boolean } = {},
) => ({
  playerCode,
  fixtureCode,
  started: parts.started ?? true,
  played: parts.played === undefined ? true : parts.played,
  arrived: { fpl: true, pl: parts.pl ?? true },
  stats,
  state: "complete" as const,
});
