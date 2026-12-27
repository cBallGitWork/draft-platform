import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { nextDeadline } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { LINEUP_DUE_BEFORE_DEADLINE_MS } from "../lineup/lineupLimits";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { leagueOffers } from "../trades/tradeClose";

// "Run this timed job now" (spec/20, S20.17; #2288): an e2e run's throwaway server has its timed
// jobs off, so a test passes a deadline, a waiver run or its trade offers' closing by asking for the
// job here. It runs the job's own entry point, never a copy, as at `now`, which a test sets past the
// time it wants passed (a deadline, a run time), since a real server's clock can't be moved.

/** Runs one timed job, as it would run at `now` (by default, now): `deadlines` records every
 *  league's passed deadlines, as the deadline alarm does, `waivers` starts the league's waiver run
 *  or its free agents' return to waivers if due, and `offers` closes the league's offers whose time
 *  is up. What the job starts after (a run's tries, the auto team's lineups) runs on its own. */
export const runJobNow = internalMutation({
  args: { job: v.union(v.literal("deadlines"), v.literal("waivers"), v.literal("offers")), leagueId: v.id("leagues"), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { job, leagueId, now }) => {
    refuseUnlessE2E();
    if (job === "deadlines") await ctx.runMutation(internal.gameweeks.deadlineRecorder.recordDueDeadlines, { now });
    else if (job === "waivers") await ctx.runMutation(internal.waivers.waiverRun.runLeagueDue, { leagueId, now });
    else await ctx.runMutation(internal.trades.tradeClose.closeLeagueDue, { leagueId, now });
    return null;
  },
});

/** Ends each of the league's trades in review now, as its timer does 24 hours after the accept
 *  (`tradeReview.finish`), which an e2e run can't wait for: blocked under a vote most voted
 *  against, otherwise made. The timer is cancelled, so it never fires as well. */
export const endTradeReviews = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    for (const { _id: offerId, review } of await leagueOffers(ctx, leagueId)) {
      if (review === undefined) continue;
      await ctx.scheduler.cancel(review.scheduledId);
      await ctx.runMutation(internal.trades.tradeReview.finish, { offerId });
    }
    return null;
  },
});

/** Passes the league's next deadline now, by the server's own clock, so its screens lock as at a
 *  real deadline (lineup week, #2291): `runJobNow`'s `deadlines` records a deadline as at a later
 *  time, which the screens, reading the real clock, still show as to come. The deadline is recorded
 *  as falling now, in this league alone, so no other league on the run's server begins its
 *  gameweek, and the matches keep their kickoffs, as under a longer deadline rule. Then, as the
 *  deadline alarm does, the auto team sets the league's lineups and the recorder stores what has
 *  begun. Returns the gameweek begun. */
export const passNextDeadline = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.number(),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    const now = Date.now();
    const next = await saveGameweekOf(ctx, leagueId, now);
    if (next.kind !== "open") throw new Error(`League ${leagueId}'s season is over: it has no deadline to come`);
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: next.gameweek, deadline: now, recordedAt: now });
    await ctx.scheduler.runAfter(0, internal.lineup.autoTeam.atDeadline, { leagueId, gameweek: next.gameweek });
    await ctx.runMutation(internal.gameweeks.deadlineRecorder.recordDueDeadlines, { now });
    return next.gameweek;
  },
});

/** Files the league's deadline letters as the cron would a day before its next deadline (S16.14),
 *  which an e2e run's server, its timed jobs off, never does and a test can't wait for. The
 *  letters read the deadline as to come, as it is by the server's clock. */
export const fileDeadlineLetters = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    const next = nextDeadline(await leagueDeadlines(ctx, leagueId), Date.now());
    if (next === null) throw new Error(`League ${leagueId}'s season is over: it has no deadline to come`);
    await ctx.runMutation(internal.mail.deadlineLetter.fileLeague, { leagueId, now: next.at - LINEUP_DUE_BEFORE_DEADLINE_MS });
    return null;
  },
});
