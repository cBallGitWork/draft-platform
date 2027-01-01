import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

// The gameweeks Away mode set a team's lineup (spec/09: "The table and the matchup mark a team on
// the auto team"; #5057), kept as each deadline passes (autoTeam.ts `atDeadline`), so the matchup
// marks a gameweek gone as it was, whatever the switch says now. A gameweek before this was kept
// has no row, and shows no mark.

const rowOf = (ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number) =>
  ctx.db
    .query("awayGameweeks")
    .withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek).eq("teamId", teamId))
    .unique();

/** Keeps whether Away mode set the team's lineup in `gameweek`; run again, as a deadline taken back
 *  passes again, it keeps the later answer. */
export async function keepAway(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number, away: boolean): Promise<void> {
  const row = await rowOf(ctx, leagueId, teamId, gameweek);
  if (away && row === null) await ctx.db.insert("awayGameweeks", { leagueId, gameweek, teamId });
  if (!away && row !== null) await ctx.db.delete("awayGameweeks", row._id);
}

/** Whether Away mode set the team's lineup in `gameweek`, as kept at its deadline. */
export const wasAwayIn = async (ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number): Promise<boolean> =>
  (await rowOf(ctx, leagueId, teamId, gameweek)) !== null;
