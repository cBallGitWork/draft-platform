import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../../_generated/server";
import { sideTeamStats } from "../../schema";

// Each match's five team stats (#45; spec/10, The match page), read with its points by Sportmonks'
// live tick and late stats (feed/sportmonksTeamStats.ts, #1426) and stored one row a match.
// Each read replaces the held five, as they are running totals. A read with none, or one that fails,
// leaves them; a failure is on the team stats feed's own row (#522).

/** One side's five; null for one not sent. */
export type SideTeamStats = Infer<typeof sideTeamStats>;

/** A match's held five; null before its first read with any. */
export function heldTeamStatsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchTeamStats"> | null> {
  return ctx.db
    .query("matchTeamStats")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** One read's five over the match's row. A figure the read leaves out keeps the one held, as a read cut
 *  off takes nothing away (spec/10 `S10.12`). A read that changes nothing is not written, so a screen
 *  reading the row is not woken each minute. */
export const store = internalMutation({
  args: { fixtureCode: v.number(), home: sideTeamStats, away: sideTeamStats },
  returns: v.null(),
  handler: async (ctx, next) => {
    const held = await heldTeamStatsOf(ctx, next.fixtureCode);
    if (held === null) {
      await ctx.db.insert("matchTeamStats", next);
      return null;
    }
    const [home, away] = [withHeld(held.home, next.home), withHeld(held.away, next.away)];
    if (sameSide(held.home, home) && sameSide(held.away, away)) return null;
    await ctx.db.patch("matchTeamStats", held._id, { home, away });
    return null;
  },
});

function withHeld(held: SideTeamStats, next: SideTeamStats): SideTeamStats {
  return {
    shots: next.shots ?? held.shots,
    shotsOnTarget: next.shotsOnTarget ?? held.shotsOnTarget,
    possession: next.possession ?? held.possession,
    corners: next.corners ?? held.corners,
    yellowCards: next.yellowCards ?? held.yellowCards,
    redCards: next.redCards ?? held.redCards,
  };
}

/** Field by field, as a stored document's keys need not come back in the order they were written. */
function sameSide(held: SideTeamStats, next: SideTeamStats): boolean {
  return (Object.keys(next) as (keyof SideTeamStats)[]).every((stat) => held[stat] === next[stat]);
}
