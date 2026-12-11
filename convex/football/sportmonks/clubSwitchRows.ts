import { v } from "convex/values";
import type { TableNames } from "../../_generated/dataModel";
import { internalQuery, type QueryCtx } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { linkedClubs } from "./fplLinksSync";
import { savedSetting } from "../../shared/platformSettingRows";
import { NESTED, OWN_CODE, placeCodesOf, swapPlaceCodes, unlinkedStandIns, type CodePlace, type Row } from "./playerSwitchRows";

// Every place saved data holds a club by FPL's code, and the rewrite of one row onto Sportmonks'
// ids: the list the clubs switch works from (#3160, part of #3019), the players' list's shape
// (playerSwitchRows.ts). Clubs move onto Sportmonks' ids with the players (S20.34), and the switch
// waits on no link: a club none places moves onto a stand-in (S20.38). The Sportmonks tables'
// `clubCode`s are Sportmonks' ids already.

/** Each table holding club codes, and where in its rows. */
export const CLUB_CODE_PLACES = {
  clubs: OWN_CODE,
  clubColours: OWN_CODE,
  plPointsOverrides: { fields: ["clubCode"] },
  players: { fields: ["clubCode"] },
  fixtures: { fields: ["homeClubCode", "awayClubCode"] },
  scoutingPlayers: { fields: ["clubCode"] },
  playerMatchStats: { fields: ["clubCode"] },
  // Each man the lineup named, his club null for one the football sync didn't hold.
  deadlineStars: NESTED,
} as const satisfies Partial<Record<TableNames, CodePlace>>;

export type ClubCodeTable = keyof typeof CLUB_CODE_PLACES;

/** Every club code a row of `table` holds, in the row's order. */
export function clubCodesOf(table: ClubCodeTable, row: Row): number[] {
  return placeCodesOf(CLUB_CODE_PLACES[table], "clubCode", row);
}

/** A row of `table` on Sportmonks' club ids: each FPL club code it holds swapped through `keys`,
 *  its Sportmonks id or, for a club no link places, its stand-in (`switchKeys`, S20.38). A code
 *  `keys` lacks throws, never passes through, so no row is left half on FPL's codes. */
export function rowOnSportmonksClubIds<R extends Row>(table: ClubCodeTable, row: R, keys: ReadonlyMap<number, number>): R {
  return swapPlaceCodes(CLUB_CODE_PLACES[table], "clubCode", row, (code) => {
    const id = keys.get(code);
    if (id === undefined) throw new Error(`FPL club code ${code} in ${table} has no Sportmonks link or stand-in`);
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
 *  `clubs` has it: the admin's list, which the clubs switch no longer waits on (S20.38). `clubs`
 *  keeps every club FPL has ever sent (only marked dropped), and every other club code came from
 *  one, so it and the admin's two tables are searched. Once the switch is done, each club it moved
 *  onto a stand-in, till linked. */
export const unlinkedClubs = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), name: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    if ((await savedSetting(ctx, "clubKey")) === "sportmonksId") {
      const unlinked = await unlinkedStandIns(ctx, "club", await sportmonksClubIds(ctx));
      const nameOf = async (standIn: number) => (await ctx.db.query("clubs").withIndex("by_code", (q) => q.eq("code", standIn)).first())?.name ?? null;
      return await Promise.all(unlinked.map(async ({ fplCode, standIn }) => ({ fplCode, name: await nameOf(standIn) })));
    }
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
