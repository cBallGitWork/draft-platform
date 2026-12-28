import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { sendInvite } from "../joining/invites";
import { createLeague } from "../leagues/leagues";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { getLeague } from "../shared/leagueAccess";
import { botEmail, SEEDED_DOMAIN, seededCommissioner } from "../shared/testManagers";
import { adminEmail } from "../signIn/allowedEmails";
import { BOT_NAMES } from "./testLeagueLimits";

// An e2e test's starting league (spec/20, S20.17; #2288): the admin, a commissioner and four
// managers, made through the app's own functions as people would, never raw rows. The admin makes
// the league naming the commissioner, the commissioner invites each manager, and each takes the
// invite up as signing in does. Every call makes a league and people of its own, so tests never
// share one. A test signs each in through the fake world's caught emails (scripts/fake-world.mjs).
// With `bots`, the managers are seeded bots, who pick by hand as anyone does, but whose auto-picks
// start the next clock at once (S20.49), so a draft they all hand to auto-pick runs to its end in
// seconds (tests/e2e/liveDraft.e2e.spec.ts).

/** The managers a seeded league has, one team each, and so its maximum of teams. */
export const SEEDED_MANAGERS = 4;

/** What a seed's people and league carry in their names, so no two seeds share one. */
export const seedTag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Makes the league, the commissioner and the managers, each on a team of their own, and says who
 *  they are. The admin is the deployment's own (ADMIN_EMAIL). */
export const seed = internalMutation({
  args: { bots: v.optional(v.boolean()) },
  returns: v.object({
    leagueId: v.id("leagues"),
    leagueName: v.string(),
    admin: v.string(),
    commissioner: v.string(),
    managers: v.array(v.string()),
  }),
  handler: async (ctx, { bots }) => {
    refuseUnlessE2E();
    const tag = seedTag();
    const admin = adminEmail();
    const commissioner = seededCommissioner(tag);
    const managers = Array.from({ length: SEEDED_MANAGERS }, (_, i) => (bots ? botEmail(BOT_NAMES[i], tag) : `manager${i + 1}-${tag}@${SEEDED_DOMAIN}`));
    const leagueName = `E2E ${tag}`;

    const leagueId = await seededLeague(ctx, { leagueName, maxTeams: SEEDED_MANAGERS, commissioner, managers });
    return { leagueId, leagueName, admin, commissioner, managers };
  },
});

/** The user signed in as `email`, made as having opened a sign-in link, so nothing emails them one. */
export async function openedUser(ctx: MutationCtx, email: string): Promise<Id<"users">> {
  return await ctx.db.insert("users", { email, emailVerificationTime: Date.now() });
}

/** A league the admin makes, naming `commissioner`, who invites each of `managers`, each taking a
 *  team by taking the invite up, as people would. Shared with a Spark run's accounts (spark.ts) and
 *  test mode's test league (testLeague.ts). */
export async function seededLeague(
  ctx: MutationCtx,
  { leagueName, maxTeams, commissioner, managers }: { leagueName: string; maxTeams: number; commissioner: string; managers: string[] },
): Promise<Id<"leagues">> {
  const leagueId = await createLeague(ctx, adminEmail(), { name: leagueName, maxTeams, commissionerEmail: commissioner });
  for (const email of managers) {
    const inviteId = await sendInvite(ctx, commissioner, await getLeague(ctx, leagueId), { email });
    await ctx.runMutation(internal.joining.invites.takeUp, { inviteId, email });
    const invite = await ctx.db.get("invites", inviteId);
    if (invite?.joined === undefined) throw new Error(`${email} couldn't take up the seed's invite: ${invite?.couldNotJoin ?? "it is gone"}`);
  }
  return leagueId;
}
