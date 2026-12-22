import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { FEWEST_TEAMS } from "../leagues/leagueLimits";
import { everyLeague } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { adminEmail } from "../signIn/allowedEmails";
import { endSignIn } from "../signIn/deleteAccount";
import { refuseUnlessE2E } from "./e2eGate";
import { seededLeague } from "./seed";

// A Spark run's throwaway accounts (Forge's bug hunt, forge#93): Forge's Cortana script makes them
// at a run's start and clears them at its end, and calls the site's public functions as each one.
// One league of the run's own, made as the e2e seed makes one: account A is its commissioner, who
// invites each other account, and each takes a team by taking the invite up. Each account's email carries the run's id, so a run's people are
// found again by email alone. Every account has opened a sign-in link already, so none is sent one;
// invites are emailed, which the dev deployment's dead OUTSIDE_WORLD_URL keeps from leaving it. Like the seed beside it, it runs only where the test-only setting is on.

/** Josh's cap, which Cortana also holds: at most this many accounts a run. */
export const MOST_ACCOUNTS = 7;
/** The run ids Cortana gives: `spark-`, when it started, and four random letters. */
const RUN_ID = /^spark-\d{12}-[a-z0-9]{4}$/;
/** The run's emails' domain: example.com's, which never receives mail. */
const SPARK_DOMAIN = "e2e.example.com";

/** Account `index`'s letter: A, B, C… */
const letter = (index: number) => String.fromCharCode("a".charCodeAt(0) + index);
/** The email of the run's account `index`. */
export const sparkEmail = (runId: string, index: number) => `${runId}-${letter(index)}@${SPARK_DOMAIN}`;

/** Throws unless `runId` is one Cortana gives. */
function checkRunId(runId: string): void {
  if (!RUN_ID.test(runId)) throw new Error(`"${runId}" isn't a Spark run id, such as spark-202612081200-ab12`);
}

/** The user signed in as `email`, made as having opened a sign-in link, so nothing emails them one. */
async function openedUser(ctx: MutationCtx, email: string): Promise<Id<"users">> {
  return await ctx.db.insert("users", { email, emailVerificationTime: Date.now() });
}

export const makeAccounts = internalMutation({
  args: { runId: v.string(), count: v.number() },
  returns: v.array(v.object({ userId: v.id("users"), email: v.string(), leagueId: v.id("leagues"), teamId: v.optional(v.id("teams")), role: v.string() })),
  handler: async (ctx, { runId, count }) => {
    refuseUnlessE2E();
    checkRunId(runId);
    if (!Number.isInteger(count) || count < 1 || count > MOST_ACCOUNTS) throw new Error(`a Spark run has 1 to ${MOST_ACCOUNTS} accounts`);
    const emails = Array.from({ length: count }, (_, i) => sparkEmail(runId, i));
    const userIds: Id<"users">[] = [];
    for (const email of emails) userIds.push(await openedUser(ctx, email));
    const leagueId = await seededLeague(ctx, {
      leagueName: `Spark ${runId.slice(-4)}`,
      maxTeams: Math.max(count - 1, FEWEST_TEAMS),
      commissioner: emails[0],
      managers: emails.slice(1),
    });
    const teams = await teamsOf(ctx, leagueId);
    const accounts = emails.map((email, i) => {
      const team = teams.find((each) => each.managerEmail === email);
      return { userId: userIds[i], email, leagueId, ...(team ? { teamId: team._id } : {}), role: team ? `manages team ${team.number}` : "commissioner" };
    });
    return accounts;
  },
});

export const clearAccounts = internalMutation({
  args: { runId: v.string() },
  returns: v.object({ left: v.array(v.string()) }),
  handler: async (ctx, { runId }) => {
    refuseUnlessE2E();
    checkRunId(runId);
    const emails = Array.from({ length: MOST_ACCOUNTS }, (_, i) => sparkEmail(runId, i));
    // The run's league goes the way any deleted league goes, at once and telling no one.
    const leagues = (await everyLeague(ctx, "so a Spark run's league could be left behind")).filter(
      (league) => league.commissionerEmail !== undefined && emails.includes(league.commissionerEmail) && !league.deletion,
    );
    for (const league of leagues) {
      const scheduledId = await ctx.scheduler.runAfter(0, internal.leagues.leagueDeletion.deleteForGood, { leagueId: league._id, tell: [] });
      await ctx.db.patch("leagues", league._id, { deletion: { by: adminEmail(), deletesAt: Date.now(), scheduledId } });
    }
    for (const email of emails) await endSignIn(ctx, email);
    const left: string[] = [];
    for (const email of emails) {
      if ((await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first()) !== null) left.push(`user ${email}`);
    }
    return { left };
  },
});
