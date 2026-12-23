import { v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { botsOf, seedTestLeague } from "../e2e/testLeague";
import { leaguesOf } from "../leagues/myLeagues";
import { nameOf } from "../shared/displayNames";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { adminOf, getLeague } from "../shared/leagueAccess";
import { mintTestSignIn } from "../signIn/testManager";

// Test mode's test leagues (spec/20 S20.27, S20.28; #3087, #3088): on staging, the admin seeds a
// league of bots and signs in as any of them. Only he is let in, and each refuses on a deployment
// without the test-only setting (shared/e2eGate.ts). His panel is
// src/admin/testLeague/TestLeaguePanel.tsx.

/** Seeds a test league (e2e/testLeague.ts): the league made, and its name. */
export const seed = mutation({
  args: {},
  returns: v.object({ leagueId: v.id("leagues"), name: v.string() }),
  handler: async (ctx) => {
    await adminOf(ctx);
    refuseUnlessE2E();
    return await seedTestLeague(ctx);
  },
});

/** The bots the admin can sign in as, by league: each league with one on his list of leagues
 *  (myLeagues.ts), but one being deleted, and whether there were more leagues than it read. */
export const bots = query({
  args: {},
  returns: v.object({
    leagues: v.array(
      v.object({
        leagueId: v.id("leagues"),
        leagueName: v.string(),
        bots: v.array(v.object({ teamId: v.id("teams"), teamName: v.string(), managerName: v.string() })),
      }),
    ),
    more: v.boolean(),
  }),
  handler: async (ctx) => {
    const admin = await adminOf(ctx);
    refuseUnlessE2E();
    const { leagues, cut } = await leaguesOf(ctx, admin);
    const found = [];
    for (const { leagueId, name, deletion } of leagues) {
      if (deletion !== undefined) continue;
      const inLeague = await Promise.all(
        (await botsOf(ctx, leagueId)).map(async ({ team, email }) => ({ teamId: team._id, teamName: team.name, managerName: await nameOf(ctx, email) })),
      );
      if (inLeague.length > 0) found.push({ leagueId, leagueName: name, bots: inLeague });
    }
    return { leagues: found, more: cut };
  },
});

/** A token that signs the admin's browser in as the team's bot, once and within a minute
 *  (signIn/testManager.ts). */
export const signInAs = mutation({
  args: { teamId: v.id("teams") },
  returns: v.object({ token: v.string() }),
  handler: async (ctx, { teamId }) => {
    await adminOf(ctx);
    const team = await ctx.db.get("teams", teamId);
    // A league being deleted is frozen first (leagues/leagueDeletion.ts), test mode or not.
    if (team !== null) await getLeague(ctx, team.leagueId);
    refuseUnlessE2E();
    return { token: await mintTestSignIn(ctx, team) };
  },
});
