import { v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { refuseUnlessE2E } from "../e2e/e2eGate";
import { bringNextDeadline, setGameweekDeadline } from "../gameweeks/setDeadline";
import { E2E_FUNCTIONS_SETTING } from "../outbound/deploymentSettings";
import { adminOf } from "../shared/leagueAccess";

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

/** Sets gameweek `gameweek`'s 15-minute deadline to `deadline`, moving its kickoffs
 *  (gameweeks/setDeadline.ts). */
export const setDeadline = mutation({
  args: { gameweek: v.number(), deadline: v.number() },
  returns: v.null(),
  handler: async (ctx, { gameweek, deadline }) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    await setGameweekDeadline(ctx, gameweek, deadline);
    return null;
  },
});

/** Brings the next gameweek not yet begun to its deadline now, so its lineups lock (#3082):
 *  returns which gameweek it moved. */
export const nextDeadline = mutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    return await bringNextDeadline(ctx, Date.now());
  },
});
