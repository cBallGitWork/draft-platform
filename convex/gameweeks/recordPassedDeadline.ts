import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { stillToDraft } from "../draft/draftRow";
import { logFailure } from "../shared/errors";

// Apart from passedDeadlines.ts, which the screens' previews reach through the rules: the draft's
// row brings the server's own code with it, which a browser can't run.

/** Records the league's `deadline` for the gameweek as passed at `now`, with whether the league was
 *  still to draft then, which the gameweek keeps whatever its squads hold later (S04.53, S04.62).
 *  Where that can't be read (a draft row written by hand twice), it is logged and the deadline is
 *  recorded without it, so the fault stays the league's own: the callers record every league in
 *  one go, and the gameweek is then judged as the league stands (`toDraftAsPassed`). */
export async function recordPassedDeadline(ctx: MutationCtx, leagueId: Id<"leagues">, gameweek: number, deadline: number, now: number): Promise<void> {
  let toDraft: boolean | undefined;
  try {
    toDraft = await stillToDraft(ctx, leagueId);
  } catch (error: unknown) {
    logFailure(`League ${leagueId}'s gameweek ${gameweek} was recorded without whether it was still to draft`, error);
  }
  await ctx.db.insert("passedDeadlines", { leagueId, gameweek, deadline, recordedAt: now, stillToDraft: toDraft });
}
