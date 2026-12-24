import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { waitingAsksToVotes } from "../leagues/commissionerAsks";
import { scheduleEveryLeague } from "../shared/cappedRead";

// The one-off for #3179 (Craig, 19 Nov 2026, on #2735): the admin's Asks to be commissioner panel
// went, so each ask still waiting there becomes a vote starting the day it runs, or is dropped
// (`waitingAsksToVotes`, spec/01 S01.3, S01.7). Each league changes in its own transaction
// (scheduleEveryLeague), so one that throws leaves every other league's change standing and its
// own error, naming it, in the deployment's logs. Running it again does nothing. Run it once on
// each deployment:
//   npx convex run migrations/waitingAsksToVotes:everyLeague
//   npx convex run --prod migrations/waitingAsksToVotes:everyLeague

/** Turns one league's waiting asks into its vote. */
export const oneLeague = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    await waitingAsksToVotes(ctx, leagueId);
    return null;
  },
});

/** Schedules each league's change in its own transaction. */
export const everyLeague = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await scheduleEveryLeague(ctx, internal.migrations.waitingAsksToVotes.oneLeague, "so some asks would keep waiting for nobody");
    return null;
  },
});
