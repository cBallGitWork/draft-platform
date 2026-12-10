import { v } from "convex/values";
import type { TableNames } from "../../_generated/dataModel";
import { internalQuery, type QueryCtx } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { linkedClubs } from "./fplLinksSync";
import { swapPlaceCodes, type CodePlace, type Row } from "./playerSwitchRows";

// Every place saved data holds a club by FPL's code, and the rewrite of one row onto Sportmonks'
// ids: the list the clubs switch works from (#3160, part of #3019), the players' list's shape
// (playerSwitchRows.ts). Clubs move onto Sportmonks' ids with the players (S20.34), and the switch
// waits for every link (S20.35). The Sportmonks tables' `clubCode`s are Sportmonks' ids already.

/** Each table holding club codes, and where in its rows. */
export const CLUB_CODE_PLACES = {
  clubs: { fields: ["code"] },
  clubColours: { fields: ["code"] },
  plPointsOverrides: { fields: ["clubCode"] },
  players: { fields: ["clubCode"] },
  fixtures: { fields: ["homeClubCode", "awayClubCode"] },
  scoutingPlayers: { fields: ["clubCode"] },
  playerMatchStats: { fields: ["clubCode"] },
  // Each man the lineup named, his club null for one the football sync didn't hold.
  deadlineStars: { nested: true },
} as const satisfies Partial<Record<TableNames, CodePlace>>;

export type ClubCodeTable = keyof typeof CLUB_CODE_PLACES;

/** A row of `table` on Sportmonks' club ids: each FPL club code it holds swapped through
 *  `sportmonksIds`. A code the map lacks throws, never passes through ("Wait for every link"). */
export function rowOnSportmonksClubIds<R extends Row>(table: ClubCodeTable, row: R, sportmonksIds: ReadonlyMap<number, number>): R {
  return swapPlaceCodes(CLUB_CODE_PLACES[table], "clubCode", row, (code) => {
    const id = sportmonksIds.get(code);
    if (id === undefined) throw new Error(`FPL club code ${code} in ${table} has no Sportmonks link`);
    return id;
  });
}

/** Each linked club's Sportmonks id by its FPL code: what the clubs switch rewrites rows through. */
export async function sportmonksClubIds(ctx: QueryCtx): Promise<Map<number, number>> {
  return new Map((await linkedClubs(ctx)).map(({ code, fplCode }) => [fplCode, code]));
}

/** The most rows read of each table searched: every club FPL has sent, with room. */
const CLUBS_READ_MOST = 500;

/** Each club code saved data holds with no Sportmonks link, by FPL's code with its name where
 *  `clubs` has it: what the clubs switch refuses on. `clubs` keeps every club FPL has ever sent
 *  (only marked dropped), and every other club code came from one, so it and the admin's two
 *  tables are searched; should a code slip through, the switch throws on it. */
export const unlinkedClubs = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), name: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    const readAll = <T extends "clubs" | "clubColours" | "plPointsOverrides">(table: T) =>
      takeAllOrThrow(ctx.db.query(table), CLUBS_READ_MOST, `More than ${CLUBS_READ_MOST} rows of ${table} are held`);
    const clubs = await readAll("clubs");
    const names = new Map(clubs.map(({ code, name }) => [code, name]));
    const held = new Set([...clubs.map(({ code }) => code), ...(await readAll("clubColours")).map(({ code }) => code)]);
    for (const { clubCode } of await readAll("plPointsOverrides")) held.add(clubCode);
    for (const { fplCode } of await linkedClubs(ctx)) held.delete(fplCode);
    return [...held].sort((a, b) => a - b).map((fplCode) => ({ fplCode, name: names.get(fplCode) ?? null }));
  },
});
