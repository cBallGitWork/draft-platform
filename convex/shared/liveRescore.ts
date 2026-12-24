import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { everyLeague } from "./cappedRead";
import { anyLiveScores, heldLiveScores } from "./liveScoreRows";
import { placeOf } from "../squads/squadPlace";

// The live rows (table/liveScores.ts) as the changes that move them ask for them again, kept apart
// from the scorer they run so a match's records (stats/matchStats.ts), an override, a squad move or
// a scoring fix (scoring/siteScoring.ts) can ask without importing it. Plain helpers: no Convex function lives here.

/** Asks for the league's live rows again, now, where it holds any: for a change between ticks
 *  that moves the gameweek's scores. */
export async function rescoreLive(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const gameweeks = [...(await heldLiveScores(ctx, leagueId)).keys()];
  if (gameweeks.length > 0) await ctx.scheduler.runAfter(0, internal.table.liveScores.scoreLeague, { leagueId, gameweeks });
}

/** `rescoreLive` for every league holding a row: for a match's records or state written between
 *  ticks, a correction, full time or the lock. */
export async function rescoreEveryLive(ctx: MutationCtx): Promise<void> {
  if (!(await anyLiveScores(ctx))) return;
  for (const league of await everyLeague(ctx, "so some would keep a stale live score")) await rescoreLive(ctx, league._id);
}

/** `rescoreLive` for each league where a team holds the man: for a change to his own stats alone,
 *  the admin's hand-set figure (`S07.17`), which moves no other league's scores. */
export async function rescoreLiveHolding(ctx: MutationCtx, playerCode: number): Promise<void> {
  if (!(await anyLiveScores(ctx))) return;
  for (const league of await everyLeague(ctx, "so some holding him would keep a stale live score")) {
    if ((await placeOf(ctx, league._id, playerCode)) !== null) await rescoreLive(ctx, league._id);
  }
}
