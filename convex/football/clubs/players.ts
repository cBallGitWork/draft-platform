import type { Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import type { clubRecord } from "../../schema";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { inPremierLeague, premierLeagueOnly } from "../../shared/competitions";
import { folded, nameWords, namesHold } from "../../shared/foldedLetters";
import { readOnce } from "../../shared/readOnce";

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

/** Whether the player has left the Premier League: he isn't in it now (`isCurrent`). */
export const hasLeft = (player: Pick<Doc<"players">, "droppedAt" | "competition">) => !isCurrent(player);

/** Whether his name shows whole on the board and the pitch (S04.64): the admin's hand setting where
 *  he has one (wholeNames.ts), else the feed's mark. */
export function goesByWholeName({ wholeName, nameByHand }: Pick<Doc<"players">, "wholeName" | "nameByHand">): boolean {
  return nameByHand === undefined ? wholeName === true : nameByHand === "whole";
}

/** The `wholeName` a read sends for a man: there only for one whose name shows whole. */
export function wholeNameOf(player: Pick<Doc<"players">, "wholeName" | "nameByHand"> | null): { wholeName?: true } {
  return player !== null && goesByWholeName(player) ? { wholeName: true } : {};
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

/** Every Premier League player now. */
export async function everyPlayerNow(ctx: QueryCtx): Promise<Doc<"players">[]> {
  return (await Promise.all((await currentClubs(ctx)).map(({ code }) => currentPlayersAt(ctx, code)))).flat();
}

/** How well a player's names match `typed`, folded already, best lowest: a whole name ("son" is
 *  Son), then a name word starting with it ("mar" is Martin), then anywhere in a name. */
function nameMatch({ name, fullName }: Doc<"players">, typed: string): number {
  if ([name, fullName].some((each) => folded(each) === typed)) return 0;
  return [name, fullName].some((each) => nameWords(each).some((word) => word.startsWith(typed))) ? 1 : 2;
}

/** Players still in the Premier League whose short or full name holds `text`, both folded to plain
 *  letters as Scouting's and the draft room's boxes fold them, so "Odegaard" finds Ødegaard (#4408).
 *  Best match first and at most FOUND_MOST: a man past them is found by typing more of his name, as
 *  the whole name always comes first. It reads every Premier League player (about 600 rows) per
 *  search, which only the commissioner's and the admin's boxes run. */
export async function playersNamed(ctx: QueryCtx, text: string): Promise<Doc<"players">[]> {
  const typed = folded(text.trim());
  return (await everyPlayerNow(ctx))
    .filter((player) => namesHold(player, typed))
    .map((player) => ({ player, match: nameMatch(player, typed) }))
    .sort((a, b) => a.match - b.match)
    .slice(0, FOUND_MOST)
    .map(({ player }) => player);
}
