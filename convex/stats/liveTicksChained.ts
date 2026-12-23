import type { Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import type { liveTickFeed } from "../schema";
import { logFailure } from "../shared/errors";

// What each feed's live tick shares: its side of the live tick chain (#1999, liveTicks.ts), and
// marking the points it couldn't read as delayed. Apart from liveTicks.ts, which reads the feeds'
// matches, so a feed's tick can load this without loading itself back.

/** Runs a tick's `work`, which says whether it had a match to read (null when it couldn't ask), then
 *  schedules its next, even when `work` threw. */
export async function chainedTick(ctx: ActionCtx, feed: Infer<typeof liveTickFeed>, work: () => Promise<boolean | null>): Promise<null> {
  let busy: boolean | null = null;
  try {
    busy = await work();
  } finally {
    await ctx.runMutation(internal.stats.liveTicks.arrange, { feed, ranTick: true, busy });
  }
  return null;
}

/** Each live match's points marked delayed, its read having failed (spec/10 `S10.12`). Never
 *  throws: a failure is logged, and stops neither the tick nor another match. */
export async function delayLivePoints(ctx: ActionCtx, fixtureCodes: number[], readAt: number): Promise<void> {
  try {
    await ctx.runMutation(internal.stats.liveStats.delayLivePoints, { fixtureCodes, readAt });
  } catch (error: unknown) {
    logFailure(`marking match ${fixtureCodes.join(", ")}'s live points delayed failed`, error);
  }
}
