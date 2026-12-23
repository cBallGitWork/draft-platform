import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { clubRecord } from "../schema";
import { takeAllOrThrow } from "./cappedRead";
import { inPremierLeague, premierLeagueOnly } from "./competitions";
import { savedSetting } from "./platformSettingRows";
import { readOnce } from "./readOnce";

// The Premier League's clubs and players as the football sync holds them (#21): the reads that
// squads and the admin's positions both make, so each limit and the search have one home. Clubs
// and players are never deleted, only marked dropped, so a read of every row would grow each
// season: each read here is of the current ones, or of one by its code (#142).

/** The most clubs in the Premier League at once: its 20, with room. More throws, never a silent cut. */
export const CURRENT_CLUBS_MOST = 40;

/** The most players at one club at once: a squad of about 30 the feed names, with room. More
 *  throws, never a silent cut. */
export const CLUB_PLAYERS_MOST = 100;

/** The most players a search returns: enough to pick from, few enough to read. */
const FOUND_MOST = 20;

/** A player's code: the key every table holds him by, as `players.code`. */
export type PlayerCode = number;

/** Whether a club or player is in the Premier League now: the feed still sends the row, and as the
 *  Premier League's. One who moved to another competition's club keeps his row, under that one. */
export const isCurrent = (row: Pick<Doc<"players">, "droppedAt" | "competition">) => row.droppedAt === undefined && inPremierLeague(row);

/** Whether the player has left the Premier League: he isn't in it now (`isCurrent`), or the players
 *  switch found no link for him and marked him left (S20.37). */
export const hasLeft = (player: Pick<Doc<"players">, "droppedAt" | "left" | "competition">) => !isCurrent(player) || player.left === true;

/** His number at his club, as the Premier League's squad list last gave it, or null: the number
 *  his shirt wears until his manager gives him one (squadNumbers.ts), and the one on his card. */
export async function clubNumberOf(ctx: QueryCtx, playerCode: PlayerCode): Promise<number | null> {
  const held = await ctx.db.query("clubNumbers").withIndex("by_code", (q) => q.eq("code", playerCode)).unique();
  return held?.number ?? null;
}

/** The clubs in the Premier League now, the ones the feed has dropped left out. */
export function currentClubs(ctx: QueryCtx): Promise<Doc<"clubs">[]> {
  return takeAllOrThrow(
    ctx.db.query("clubs").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).filter(premierLeagueOnly),
    CURRENT_CLUBS_MOST,
    `More than ${CURRENT_CLUBS_MOST} clubs are held as current, so the list would be cut short`,
  );
}

/** The club with `code`, dropped or not and in any competition, so a man who moved to one still has
 *  a club to name, or null while the football sync holds no such club: each caller says what a
 *  missing one means. */
export function findClubByCode(ctx: QueryCtx, code: number): Promise<Doc<"clubs"> | null> {
  return ctx.db
    .query("clubs")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}

/** The club with `code`, dropped or not. A player's club is always held, so one missing throws. */
export async function clubByCode(ctx: QueryCtx, code: number): Promise<Doc<"clubs">> {
  const club = await findClubByCode(ctx, code);
  if (club === null) throw new Error(`No club with code ${code} is held`);
  return club;
}

/** A club as a screen names it. */
export type Club = Infer<typeof clubRecord>;

/** A club's row as a screen names it. */
export function clubOf({ code, name, shortName }: Doc<"clubs">): Club {
  return { code, name, shortName };
}

export type Clubs = (code: number) => Promise<Club>;

/** Clubs by code, each read once. */
export function clubsByCode(ctx: QueryCtx): Clubs {
  return readOnce((code: number) => clubByCode(ctx, code).then(clubOf));
}

/** The player with `code`, dropped or not and in any competition, so a squad can still name a man
 *  who has left (`hasLeft`), or null while the football sync holds no such player: each caller says
 *  what a missing one means. */
export function playerByCode(ctx: QueryCtx, code: number): Promise<Doc<"players"> | null> {
  return ctx.db
    .query("players")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}

/** His Sportmonks photo, or null where it has none (S12.7). His code is his Sportmonks id once the
 *  players switch has run (`playerKey`), and FPL's before it, found through his link. */
export async function sportmonksPhotoOf(ctx: QueryCtx, code: PlayerCode): Promise<string | null> {
  const sportmonksCode =
    (await savedSetting(ctx, "playerKey")) === "sportmonksId"
      ? code
      : (
          await ctx.db
            .query("sportmonksFplLinks")
            .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "player").eq("fplCode", code))
            .first()
        )?.code;
  if (sportmonksCode === undefined) return null;
  const man = await ctx.db
    .query("sportmonksPlayers")
    .withIndex("by_code", (q) => q.eq("code", sportmonksCode))
    .first();
  return man?.photo ?? null;
}

/** A squad's row whose player the football sync doesn't hold, in place of his name. Such a row is
 *  data gone wrong: a screen keeps it, so the fault is easy to spot, and every other row shows
 *  (Craig, 31 Oct 2026, #323; spec/15 Assigning players). */
export const unheldPlayerWords = (code: number) => `Error: player ${code} isn't in the football data.`;

/** How a letter, a recap or a lineup's refusal names a man the football data has lost, who has no
 *  name left to give. A screen's row for him shows `unheldPlayerWords` instead. */
export const lostPlayerName = (code: number) => `Player ${code}`;

/** His name for a letter, a recap or a refusal, or `lostPlayerName` where the football data has lost him. */
export async function playerNameOf(ctx: QueryCtx, code: PlayerCode): Promise<string> {
  return (await playerByCode(ctx, code))?.name ?? lostPlayerName(code);
}

/** The player with `code`. One the football sync doesn't hold is data gone wrong, and throws
 *  `missing`, which each caller words to say where the fault was met (the shortlist, a trade).
 *  It goes to the log, never to a manager: a failed read shows the screen's own words
 *  (src/frame/ReadFailed.tsx). A screen that keeps such a player shows `unheldPlayerWords`. */
export async function heldPlayerByCode(ctx: QueryCtx, code: number, missing: string): Promise<Doc<"players">> {
  const player = await playerByCode(ctx, code);
  if (player === null) throw new Error(missing);
  return player;
}

/** The players at the club now, the ones the feed has dropped left out. */
export function currentPlayersAt(ctx: QueryCtx, clubCode: number): Promise<Doc<"players">[]> {
  return takeAllOrThrow(
    ctx.db.query("players").withIndex("by_clubCode_and_droppedAt", (q) => q.eq("clubCode", clubCode).eq("droppedAt", undefined)).filter(premierLeagueOnly),
    CLUB_PLAYERS_MOST,
    `More than ${CLUB_PLAYERS_MOST} players are held at club ${clubCode}, so they would be cut short`,
  );
}

/** Players still in the Premier League whose full name matches `text`, best first. */
export function playersNamed(ctx: QueryCtx, text: string): Promise<Doc<"players">[]> {
  return ctx.db
    .query("players")
    .withSearchIndex("search_fullName", (q) => q.search("fullName", text).eq("droppedAt", undefined))
    .filter(premierLeagueOnly)
    .take(FOUND_MOST);
}
