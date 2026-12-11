import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { draftIsOver } from "../draft/draftRow";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { refuse, runnerOf } from "../shared/leagueAccess";
import { underWayIn } from "./waiverLock";
import { runWaivers } from "./waiverRun";
import { dropRefusals } from "./waivers";

// Run waivers now (spec/08 `S08.31`; Craig's answers on #2865): the commissioner or co-commissioner
// runs the league's waiver claims at once, on Commissioner › Gameweeks, instead of waiting for the
// next run time. It counts as the first run after the gameweek: the claims whose 24 hours are up
// are decided, and free agency opens. The run times still run for players still on waivers.

/** Why Run waivers now was refused. `locked` is also the greyed button's line on the screen. */
export const runNowRefusals = {
  notDrafted: dropRefusals.notDrafted,
  locked: (gameweek: number) => `Waivers can't run from the deadline until GW${gameweek}'s last match.`,
};

/** Runs the league's waivers now, as a run at this moment: refused before the draft is over and in
 *  the lock, from the deadline until the gameweek's last match. */
export const runNow = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    await runnerOf(ctx, leagueId);
    if (!(await draftIsOver(ctx, leagueId))) refuse(runNowRefusals.notDrafted);
    const now = Date.now();
    const underWay = await underWayIn(ctx, await leagueDeadlines(ctx, leagueId), now);
    if (underWay !== null) refuse(runNowRefusals.locked(underWay));
    await runWaivers(ctx, leagueId, now);
    return null;
  },
});
