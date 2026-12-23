// A past season's FPL players with their names and club (#3090; spec/14 S14.16), so the link run
// can match a man who has since left the Premier League to a Sportmonks man (Craig, 8 Dec 2026, on
// #3022: "remember we are getting away from fpl"). Shaped from the season's FPL player list the
// copy already reads (pastSeasonRows.ts), and stored with the season by scripts/past-season.mjs.
// Imports at runtime only pastSeasonRows.ts (by its file name), so the script reads it in plain
// Node. The shaping is pure; `pastFplMan` reads a stored man back.

import type { QueryCtx } from "../_generated/server";
import { fplPlayers, isRecord } from "./pastSeasonRows.ts";

/** One man in the season's FPL list, as pastSeasonPlayers stores him. */
export interface PastSeasonPlayer {
  season: number;
  playerCode: number;
  shortName: string;
  fullName: string;
  /** His FPL club that season, by its name. */
  club: string;
  /** YYYY-MM-DD, where the list gives one. */
  birthDate?: string;
}

/** Each FPL club's name by its id that season: from `teams` where the run names them (an older
 *  season's list holds its elements alone), otherwise the FPL list's own (bootstrap-static's `teams`). */
export function fplClubsById(fplList: unknown, teams?: unknown): Map<number, string> {
  const list = teams ?? (isRecord(fplList) ? fplList.teams : undefined);
  if (!Array.isArray(list)) throw new Error("The FPL list names no clubs: name the season's with --teams");
  const clubs = new Map<number, string>();
  for (const team of list) {
    const id = isRecord(team) ? Number(team.id) : NaN;
    if (!Number.isInteger(id) || !isRecord(team) || typeof team.name !== "string" || team.name === "") throw new Error("An FPL club has no id or name");
    clubs.set(id, team.name);
  }
  return clubs;
}

/** A text field of an FPL player, or a throw naming him. */
function textOf(player: Record<string, unknown> & { code: number }, field: string): string {
  const value = player[field];
  if (typeof value !== "string" || value === "") throw new Error(`FPL player ${player.code} has no ${field}`);
  return value;
}

/** Every man in `season`'s FPL list, less its managers, with his names, his club by `clubs` and his
 *  birth date where the list gives one. A man whose club isn't in `clubs` stops the copy, naming him. */
export function pastSeasonPlayers(season: number, bootstrap: unknown, clubs: ReadonlyMap<number, string>): PastSeasonPlayer[] {
  return fplPlayers(bootstrap).map((player) => {
    const club = clubs.get(Number(player.team));
    if (club === undefined) throw new Error(`FPL player ${player.code} is at club ${String(player.team)}, which the season's clubs don't name`);
    const born = player.birth_date;
    return {
      season,
      playerCode: player.code,
      shortName: textOf(player, "web_name"),
      fullName: `${textOf(player, "first_name")} ${textOf(player, "second_name")}`,
      club,
      ...(typeof born === "string" && born !== "" ? { birthDate: born } : {}),
    };
  });
}

/** A man in a past season's stored list by his key, the latest season's where several hold him. */
export function pastFplMan(ctx: QueryCtx, playerCode: number) {
  return ctx.db
    .query("pastSeasonPlayers")
    .withIndex("by_playerCode_and_season", (q) => q.eq("playerCode", playerCode))
    .order("desc")
    .first();
}
