import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { draftIsOver } from "../draft/draftRow";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { bylineOf, fileLetter, runnerSender, wholeLeague } from "../mail/letters";
import { ranEarlyLetter } from "../mail/waiverLetterWords";
import { refuse, runnerOf } from "../shared/leagueAccess";
import { waiversLockedWords } from "./runNowWords";
import { underWayIn } from "./waiverLock";
import { runWaivers } from "./waiverRun";
import { dropRefusals } from "./waivers";

// Run waivers now (spec/08 `S08.31`; Craig's answers on #2865): the commissioner or co-commissioner
// runs the league's waiver claims at once, on Commissioner › Gameweeks, instead of waiting for the
// next run time. It counts as the first run after the gameweek: the claims whose 24 hours are up
// are decided, and free agency opens. The run times still run for players still on waivers. The
// claims' own letters tell managers; a press with no claim decided sends the whole league one letter
// of its own (S08.40; Craig, 24 Dec 2026, on #3410: "Send one letter").

/** Why Run waivers now was refused. */
export const runNowRefusals = {
  notDrafted: dropRefusals.notDrafted,
  locked: waiversLockedWords,
};

/** Runs the league's waivers now, as a run at this moment: refused before the draft is over and in
 *  the lock, from the deadline until the gameweek's last match. With no claim decided (none in, or
 *  only bids still inside their 24 hours), it tells the whole league it ran early (#4354). */
export const runNow = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    if (!(await draftIsOver(ctx, leagueId))) refuse(runNowRefusals.notDrafted);
    const now = Date.now();
    const underWay = await underWayIn(ctx, leagueId, await leagueDeadlines(ctx, leagueId), now);
    if (underWay !== null) refuse(runNowRefusals.locked(underWay));
    if ((await runWaivers(ctx, leagueId, now)) === 0) {
      await fileLetter(ctx, league, "waivers", await wholeLeague(ctx, league), ranEarlyLetter(bylineOf(email)), { readBy: email, sender: runnerSender(league, email) });
    }
    return null;
  },
});
