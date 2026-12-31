import { v } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { mutation } from "../../_generated/server";
import { nameByHand } from "../../schema";
import { adminOf, refuse } from "../../shared/leagueAccess";
import { playerByCode } from "./players";

// Whether a man shows by his whole name on the draft board and the pitch, "Gabriel Jesus", or cut
// as any other, "G.Jesus" and "Jesus" (spec/04 S04.64; Craig, 31 Dec 2026: "Whole, admin can fix"):
// Sportmonks marks who goes by a whole name (`wholeName`), and the admin's hand setting is over it.

export const wholeNameRefusals = {
  unheld: "No such player is held.",
} as const;

/** Whether his name shows whole: the admin's hand setting where he has one, else the feed's mark. */
export function goesByWholeName({ wholeName, nameByHand: byHand }: Pick<Doc<"players">, "wholeName" | "nameByHand">): boolean {
  return byHand === undefined ? wholeName === true : byHand === "whole";
}

/** The `wholeName` a read sends for a man: there only for one whose name shows whole. */
export function wholeNameOf(player: Pick<Doc<"players">, "wholeName" | "nameByHand"> | null): { wholeName?: true } {
  return player !== null && goesByWholeName(player) ? { wholeName: true } : {};
}

/** Sets by hand whether a man's name shows whole or cut, or with null takes the hand setting off so
 *  the feed's mark counts again. The admin's alone; a load of the squads keeps it. */
export const setNameByHand = mutation({
  args: { code: v.number(), byHand: v.union(nameByHand, v.null()) },
  returns: v.null(),
  handler: async (ctx, { code, byHand }) => {
    await adminOf(ctx);
    const player = await playerByCode(ctx, code);
    if (player === null) refuse(wholeNameRefusals.unheld);
    await ctx.db.patch("players", player._id, { nameByHand: byHand ?? undefined });
    return null;
  },
});
