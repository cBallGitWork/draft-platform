import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { draftIsOver } from "../draft/draftRow";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { waiverOrderRow } from "./orderSwitch";
import { nextRunOf } from "./waiverClock";
import { windowShutSince } from "./waiverOrder";
import { waiverRowsIn } from "./waiverPlayers";

// A league's next waiver run brought forward to now, once a gameweek is over: how test mode's "Play
// a gameweek" settles bids on staging (spec/20 S20.50; e2e/gameweekRun.ts).

/** A run "Settle bids" made for a time still to come counts as made just before `now`, or no run
 *  before that time could be made, nor the free agents go back on waivers at a deadline now. */
export async function runMarksBackToNow(ctx: MutationCtx, leagueId: Id<"leagues">, now: number): Promise<void> {
  const held = await waiverOrderRow(ctx, leagueId);
  if (held === null) return;
  const ranAt = Math.min(held.ranAt, now - 1);
  const madeAt = held.madeAt === undefined ? undefined : Math.min(held.madeAt, now - 1);
  if (ranAt !== held.ranAt || madeAt !== held.madeAt) await ctx.db.patch("waiverOrders", held._id, { ranAt, madeAt });
}

/** The run to make now (waiverRunRetries.ts's `runWithRetries`), with every player on waivers
 *  claimable in it; null where there is none to make: the draft isn't over, the league has no run
 *  times, or one has been made since the latest deadline. */
export const readyForRun = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.union(v.object({ at: v.number(), backFrom: v.number() }), v.null()),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    const now = Date.now();
    if (!(await draftIsOver(ctx, leagueId)) || (await nextRunOf(ctx, leagueId, now)) === null) return null;
    const shutSince = await windowShutSince(ctx, leagueId, await leagueDeadlines(ctx, leagueId), now);
    if (shutSince === null) return null;
    for (const { _id, claimableFrom } of await waiverRowsIn(ctx, leagueId)) {
      if (claimableFrom > now) await ctx.db.patch("waiverPlayers", _id, { claimableFrom: now });
    }
    // Always after the deadline, or the free agent window would stay shut.
    return { at: Math.max(now, shutSince + 1), backFrom: shutSince };
  },
});

/** Whether a run has been made, not skipped, for `at` or later. */
export const madeSince = internalQuery({
  args: { leagueId: v.id("leagues"), at: v.number() },
  returns: v.boolean(),
  handler: async (ctx, { leagueId, at }) => {
    refuseUnlessE2E();
    return ((await waiverOrderRow(ctx, leagueId))?.madeAt ?? -Infinity) >= at;
  },
});
