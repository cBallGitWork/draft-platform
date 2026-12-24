import { v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { startFullTime, startPlay } from "../e2e/startGameweek";
import { testGameweekHow, testGameweekState } from "../schema";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { datedCodes, gameweekFixtures } from "../football/matches/fixtures";
import { adminOf } from "../shared/leagueAccess";
import { testGameweeksHeld } from "../shared/testGameweeks";

// Test mode's "Play a gameweek" and "Full time" (spec/20, S20.46 to S20.48, S20.50; #3075, #3084): on
// staging, the admin plays the next gameweek from last season's, or ends the one under way, in every
// league at once. Each refuses anyone else, and everyone on a deployment without the test-only
// setting (shared/e2eGate.ts). His panel is src/admin/testGameweek/TestGameweekPanel.tsx.

const started = v.object({ gameweek: v.number() });

/** Plays the next gameweek in every league, from its deadline to its bids (e2e/gameweekRun.ts), or
 *  carries on one stopped part-way: returns which. */
export const play = mutation({
  args: {},
  returns: started,
  handler: async (ctx) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    return { gameweek: await startPlay(ctx, Date.now()) };
  },
});

/** Ends every match of the earliest gameweek begun that isn't over: returns which. */
export const fullTime = mutation({
  args: {},
  returns: started,
  handler: async (ctx) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    return { gameweek: await startFullTime(ctx, Date.now()) };
  },
});

/** The gameweek test mode last played or ended this season, and how far it has got; null before any. */
export const latest = query({
  args: {},
  returns: v.union(
    v.object({
      gameweek: v.number(),
      how: testGameweekHow,
      state: testGameweekState,
      /** The season it was played from, by the year it starts; null for Full time. */
      recordedSeason: v.union(v.number(), v.null()),
      problem: v.union(v.string(), v.null()),
      leaguesLeft: v.array(v.string()),
      matchesEnded: v.number(),
      matches: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    const last = [...(await testGameweeksHeld(ctx)).values()].sort((one, other) => one.startedAt - other.startedAt).at(-1);
    if (last === undefined) return null;
    const { gameweek, how, state, recordedSeason = null, problem = null, leaguesLeft = [], fixtureCodes } = last;
    const matches = datedCodes(await gameweekFixtures(ctx, gameweek, "how many are left can't be told")).length;
    return { gameweek, how, state, recordedSeason, problem, leaguesLeft, matchesEnded: fixtureCodes.length, matches };
  },
});
