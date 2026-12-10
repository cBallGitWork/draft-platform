import { v } from "convex/values";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { refuseUnlessE2E } from "../e2e/e2eGate";
import { resetToBeforeDraft } from "../e2e/resetDraft";
import { latestBegun } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { bringNextDeadline, setGameweekDeadline } from "../gameweeks/setDeadline";
import { leaguesOf } from "../leagues/myLeagues";
import { E2E_FUNCTIONS_SETTING } from "../outbound/deploymentSettings";
import { historyOf, rulesSince } from "../rules/rulesHistory";
import { adminOf, getLeague } from "../shared/leagueAccess";
import { firstRunFrom } from "../waivers/waiverTimes";

// Test mode's debug panel (spec/20, S20.24 to S20.26; #3081 to #3083, #3074): on staging, the admin's
// tools for moving time on and resetting a league to before its draft. Only the admin is let in, and each tool refuses on a deployment without the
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

/** The leagues test mode's league picker offers (a reset, the next waiver run), by name, as the
 *  admin's list of leagues holds them (myLeagues.ts), and whether there were more than it read. */
export const leagues = query({
  args: {},
  returns: v.object({ leagues: v.array(v.object({ leagueId: v.id("leagues"), name: v.string() })), more: v.boolean() }),
  handler: async (ctx) => {
    const { leagues, cut } = await leaguesOf(ctx, await adminOf(ctx));
    const resettable = leagues.filter(({ deletion }) => deletion === undefined);
    return { leagues: resettable.map(({ leagueId, name }) => ({ leagueId, name })), more: cut };
  },
});

/** Resets the league to before its draft (e2e/resetDraft.ts): its managers and settings stay. */
export const resetLeague = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    await adminOf(ctx);
    // A league being deleted is frozen first (leagues/leagueDeletion.ts), test mode or not.
    await getLeague(ctx, leagueId);
    refuseUnlessE2E();
    await resetToBeforeDraft(ctx, leagueId);
    return null;
  },
});

/** Runs the league's waivers, or its free agents' return to waivers, as they would run at its next
 *  run time under the rules in force now (spec/08), through the e2e waivers job (#3083): returns
 *  that run time, or null for a league with no run times, where nothing runs. */
export const nextWaiverRun = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, { leagueId }) => {
    await adminOf(ctx);
    // A league being deleted is frozen first (leagues/leagueDeletion.ts), test mode or not.
    await getLeague(ctx, leagueId);
    refuseUnlessE2E();
    const now = Date.now();
    const begun = latestBegun(await leagueDeadlines(ctx, leagueId), now);
    const at = firstRunFrom(rulesSince(await historyOf(ctx, leagueId), leagueId, begun).waivers.runs, now);
    if (at !== null) await ctx.runMutation(internal.e2e.runJobNow.runJobNow, { job: "waivers", leagueId, now: at });
    return at;
  },
});
