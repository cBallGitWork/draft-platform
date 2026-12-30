import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { logFailure } from "../shared/errors";
import { latestEnded } from "./waiverLock";
import { waiverOrderRow } from "./orderSwitch";
import { WAIVER_CHECK_EVERY } from "./waiverTimes";

// A waiver run that fails (#2193, spec/08 Waivers and free agency, S08.23): "A run does every claim
// or none: Wednesday's 18:00 run crashing after 3 of 6 claims leaves all 6 undone, and it is tried
// again at once. A second run for the same time does nothing. Still failing after its retries, the
// admin is emailed and managers see 'Waivers delayed'" (Craig, 14 Nov 2026). The cron starts each
// run here (waiverRun.ts `startLeagueDue`); `run` there is one transaction, so a try that throws
// part-way leaves every claim undone.

/** How many times a run is tried at once, the first included, before the admin is emailed and
 *  managers see "Waivers delayed": Claude's choice. */
export const RUN_TRIES = 3;

/** Makes the league's run for `at`, tried again at once while it throws. With `backFrom`, the
 *  deadline the window shut at, each try also puts the free agents back on waivers (#1478), once a
 *  deadline, in time order: before a run after the deadline, so it hands them out, and after a
 *  catch-up run from before it, which frees those nobody claimed then. Still failing after RUN_TRIES, `runFailed` tells the admin;
 *  the cron tries it again at its next look, the run time being still unrun. */
export const runWithRetries = internalAction({
  args: { leagueId: v.id("leagues"), at: v.number(), backFrom: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, at, backFrom }) => {
    let error = "";
    for (let tries = 1; tries <= RUN_TRIES; tries++) {
      try {
        const putBack = (deadline: number) => ctx.runMutation(internal.waivers.backOnWaivers.putBackOnWaivers, { leagueId, deadline });
        if (backFrom !== null && backFrom <= at) await putBack(backFrom);
        await ctx.runMutation(internal.waivers.waiverRun.run, { leagueId, at });
        if (backFrom !== null && backFrom > at) await putBack(backFrom);
        return null;
      } catch (failed: unknown) {
        error = logFailure(`League ${leagueId}'s waiver run for ${new Date(at).toISOString()} failed, try ${tries} of ${RUN_TRIES}`, failed);
      }
    }
    await ctx.runMutation(internal.waivers.waiverRunRetries.runFailed, { leagueId, at, error });
    return null;
  },
});

/** Wording for Craig to change in the pull request: what the admin's email says of a run still failing. */
export const runFailedWords = (error: string) => ({
  failure: `The run failed ${RUN_TRIES} times in a row, so none of its claims were made: ${error}`,
  note: `Its managers see "Waivers delayed". It is tried again every ${WAIVER_CHECK_EVERY.minutes} minutes until it runs.`,
});

/** Marks the league's run for `at` delayed once its tries are spent, and emails the admin once for
 *  it, at most once a day in the league (S15.15); nothing once a run for that time or later has
 *  been made or skipped. */
export const runFailed = internalMutation({
  args: { leagueId: v.id("leagues"), at: v.number(), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { leagueId, at, error }) => {
    const league = await ctx.db.get("leagues", leagueId);
    const held = await waiverOrderRow(ctx, leagueId);
    if (league === null || (held !== null && (at <= held.ranAt || held.delayedRun === at))) return null;
    if (held !== null) await ctx.db.patch("waiverOrders", held._id, { delayedRun: at });
    else {
      // A league never run gets its row here, its run still due: `at` is after `ranAt`.
      const gameweek = await latestEnded(ctx, leagueId, await leagueDeadlines(ctx, leagueId), Date.now());
      await ctx.db.insert("waiverOrders", { leagueId, winners: [], gameweek, ranAt: at - 1, delayedRun: at });
    }
    await emailLeagueJobFailed(ctx, "waiverRun", league, { at, ...runFailedWords(error) });
    return null;
  },
});

/** Wording for Craig to change in the pull request: what the admin's email says when a league's
 *  waivers can't even be checked for a run due. */
export const startFailedWords = (error: string) => ({
  failure: `The league's waivers couldn't be checked, so no run was started: ${error}`,
  note: `They are checked again every ${WAIVER_CHECK_EVERY.minutes} minutes until that works.`,
});

/** Emails the admin that the league's waivers couldn't be checked for a run due, at most once a day
 *  in the league, in the same slot as a run that fails (S15.15). */
export const startFailed = internalMutation({
  args: { leagueId: v.id("leagues"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { leagueId, error }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league !== null) await emailLeagueJobFailed(ctx, "waiverRun", league, { at: Date.now(), ...startFailedWords(error) });
    return null;
  },
});
