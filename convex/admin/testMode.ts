import { v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { refuseUnlessE2E } from "../e2e/e2eGate";
import { DEFAULT_DEADLINE_RULE } from "../gameweeks/deadline";
import { recordPassedDeadlines } from "../gameweeks/deadlineRecorder";
import { keepGameweekKickoffs } from "../gameweeks/gameweekKickoffs";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { isGameweek, noKickoffRefusal, noSuchGameweek } from "../gameweeks/usedGameweeks";
import { E2E_FUNCTIONS_SETTING } from "../outbound/deploymentSettings";
import { followKickoffs } from "../scoring/patchKickoffs";
import { gameweekFixtures } from "../shared/fixtures";
import { adminOf, refuse } from "../shared/leagueAccess";
import { MINUTE_MS } from "../shared/time";

// Test mode's debug panel (spec/20, S20.24 to S20.26; #3081): on staging, the admin's tools for
// moving time on. Only the admin is let in, and each tool refuses on a deployment without the
// test-only setting (e2eGate.ts), so on the live site it refuses even him. His panel is
// src/admin/TestModePanel.tsx, shown only while `isOn` says so.

/** Whether this deployment has test mode on: only the admin asks. */
export const isOn = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    await adminOf(ctx);
    return Boolean(process.env[E2E_FUNCTIONS_SETTING]);
  },
});

/** Sets gameweek `gameweek`'s deadline to `deadline`: the default 15-minute one, so the gameweek's
 *  first kickoff moves to 15 minutes after it, and each league's own deadline moves with it (S20.26;
 *  Craig, 10 Dec 2026, on #3081). Every kickoff of the gameweek shifts by the same amount, so their
 *  order stays; a deadline already passed stays where it fell (S05.25), recorded first as every
 *  kickoff writer does (deadlineRecorder.ts, #150). */
export const setDeadline = mutation({
  args: { gameweek: v.number(), deadline: v.number() },
  returns: v.null(),
  handler: async (ctx, { gameweek, deadline }) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    const count = await seasonGameweekCount(ctx);
    if (!isGameweek(gameweek, count)) refuse(noSuchGameweek(gameweek, count));
    const matches = (await gameweekFixtures(ctx, gameweek, "some would keep their kickoff")).flatMap(({ _id, kickoff }) =>
      kickoff === null ? [] : [{ _id, kickoff }],
    );
    if (matches.length === 0) refuse(noKickoffRefusal(gameweek, "when its first match kicks off"));
    await recordPassedDeadlines(ctx);
    const firstKickoff = Math.min(...matches.map(({ kickoff }) => kickoff));
    const shift = deadline + DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS - firstKickoff;
    for (const match of matches) await ctx.db.patch("fixtures", match._id, { kickoff: match.kickoff + shift });
    await keepGameweekKickoffs(ctx, [gameweek]);
    await followKickoffs(ctx, Date.now());
    // Recorded again, so the deadline alarm is set for the new deadline (or it is recorded now,
    // where it is already past).
    await recordPassedDeadlines(ctx);
    return null;
  },
});
