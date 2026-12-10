// The writes scripts/past-season.mjs loads a past season with, through `convex run`: the season's
// old rows cleared a page at a time, then its rows added a batch at a time; its match rows, and its
// FPL players with their names and clubs (#3090). Internal, so only a signed-in deployment admin's
// CLI calls them. Once players are on Sportmonks' ids (S20.34), each man is saved on his through
// the link, and a man no link places is left out and goes on the admin's unlinked list (S20.35).

import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { onPlayerKey } from "../football/sportmonks/savedPlayerCodes";
import { pastSeasonPlayer, pastSeasonRow } from "../schema";
import { PAST_ROWS_ADDED_MOST, PAST_ROWS_CLEARED } from "./pastSeasonLimits";

type SeasonTable = "pastPlayerMatchStats" | "pastSeasonPlayers";

const cleared = v.object({ deleted: v.number(), more: v.boolean() });

/** Deletes up to PAST_ROWS_CLEARED of the season's rows in `table`; `more` while any are left. */
async function clearPage(ctx: MutationCtx, table: SeasonTable, season: number) {
  const rows = await ctx.db
    .query(table)
    .withIndex("by_season_and_playerCode", (q) => q.eq("season", season))
    .take(PAST_ROWS_CLEARED + 1);
  const page = rows.slice(0, PAST_ROWS_CLEARED);
  for (const row of page) await ctx.db.delete(table, row._id);
  return { deleted: page.length, more: rows.length > PAST_ROWS_CLEARED };
}

/** More than PAST_ROWS_ADDED_MOST throws, so a batch is never cut. */
function checkBatch(size: number): void {
  if (size > PAST_ROWS_ADDED_MOST) throw new Error(`A batch of ${size} rows is over the ${PAST_ROWS_ADDED_MOST} one call adds`);
}

/** Deletes a page of the season's match rows. */
export const clearSeason = internalMutation({
  args: { season: v.number() },
  returns: cleared,
  handler: (ctx, { season }) => clearPage(ctx, "pastPlayerMatchStats", season),
});

/** Adds one batch of match rows, and says how many it saved. */
export const addRows = internalMutation({
  args: { rows: v.array(pastSeasonRow) },
  returns: v.number(),
  handler: async (ctx, { rows }) => {
    checkBatch(rows.length);
    const placed = await onPlayerKey(ctx, "pastPlayerMatchStats", rows);
    for (const row of placed) await ctx.db.insert("pastPlayerMatchStats", row);
    return placed.length;
  },
});

/** Deletes a page of the season's FPL players. */
export const clearSeasonPlayers = internalMutation({
  args: { season: v.number() },
  returns: cleared,
  handler: (ctx, { season }) => clearPage(ctx, "pastSeasonPlayers", season),
});

/** Adds one batch of the season's FPL players, and says how many it saved. */
export const addPlayers = internalMutation({
  args: { players: v.array(pastSeasonPlayer) },
  returns: v.number(),
  handler: async (ctx, { players }) => {
    checkBatch(players.length);
    const placed = await onPlayerKey(ctx, "pastSeasonPlayers", players);
    for (const player of placed) await ctx.db.insert("pastSeasonPlayers", player);
    return placed.length;
  },
});
