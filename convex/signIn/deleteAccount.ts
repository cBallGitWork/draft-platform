import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { takeAllOrThrow, takeShown } from "../shared/cappedRead";
import { callerEmail, refuse } from "../shared/leagueAccess";
import { leaveTeam } from "../leagues/teamLeaving";
import { deleteRefusalOf } from "./accountWords";
import { eraseEmail } from "./emailErase";

// Deleting your account (spec/25, Deleting the account): refused while you run a league (S25.10),
// otherwise it works as leaving each of your leagues (S25.9), your sign-in ends at once (S25.8),
// and your email is erased from saved data (S25.11).

/** The most rows of one kind one person holds: past it, something is wrong, and nothing is deleted. */
const MOST_ROWS = 200;

/** The refresh tokens deleted in one go. Convex Auth adds one each time a sign-in renews, about 24 a
 *  day for a tab left open, and deletes them only at sign-out, so one sign-in can hold thousands
 *  (#4345). Past this many, the rest go a batch at a time after: his session is already gone, and
 *  Convex Auth refuses a token whose session is. */
const TOKENS_AT_ONCE = 200;

const tooMany =(email: string, what: string) => `${email} holds more than ${MOST_ROWS} ${what}: delete the account by hand`;

/** The leagues `email` runs: as commissioner (S25.10), co-commissioner, or the manager running one
 *  until a commissioner is named (S01.1; Craig, 10 Dec 2026, on #3040). A league being deleted
 *  counts: the role is his until it is gone. */
async function leaguesRunBy(ctx: QueryCtx, email: string): Promise<Doc<"leagues">[]> {
  const why = tooMany(email, "leagues");
  const leagues = [
    ...(await takeAllOrThrow(ctx.db.query("leagues").withIndex("by_commissionerEmail", (q) => q.eq("commissionerEmail", email)), MOST_ROWS, why)),
    ...(await takeAllOrThrow(ctx.db.query("leagues").withIndex("by_coCommissionerEmail", (q) => q.eq("coCommissionerEmail", email)), MOST_ROWS, why)),
    ...(await takeAllOrThrow(ctx.db.query("leagues").withIndex("by_setUpBy", (q) => q.eq("setUpBy", email)), MOST_ROWS, why)),
  ];
  return leagues.filter((league, index) => leagues.findIndex((other) => other._id === league._id) === index);
}

/** Deletes the count of failed sign-ins Convex Auth keeps against `identifier`, an email or an account. */
async function clearSignInLimit(ctx: MutationCtx, identifier: string, why: string): Promise<void> {
  for (const limit of await takeAllOrThrow(ctx.db.query("authRateLimits").withIndex("identifier", (q) => q.eq("identifier", identifier)), MOST_ROWS, why)) {
    await ctx.db.delete("authRateLimits", limit._id);
  }
}

/** Deletes up to TOKENS_AT_ONCE of `sessionId`'s refresh tokens, and schedules the next batch while
 *  any are left. */
async function clearRefreshTokens(ctx: MutationCtx, sessionId: Id<"authSessions">): Promise<void> {
  const { rows, more } = await takeShown(ctx.db.query("authRefreshTokens").withIndex("sessionId", (q) => q.eq("sessionId", sessionId)), TOKENS_AT_ONCE);
  for (const token of rows) await ctx.db.delete("authRefreshTokens", token._id);
  if (more) await ctx.scheduler.runAfter(0, internal.signIn.deleteAccount.clearRefreshTokenBatch, { sessionId });
}

/** The next batch of a deleted sign-in's refresh tokens (#4345). */
export const clearRefreshTokenBatch = internalMutation({
  args: { sessionId: v.id("authSessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    await clearRefreshTokens(ctx, sessionId);
    return null;
  },
});

/** Ends `email`'s sign-in at once: his sessions with their refresh tokens and verifiers, his accounts
 *  and their codes, the failed sign-ins counted against him, his user, and his row on the beta's
 *  allowed list (S25.8). A Spark run's people go this way too (e2e/spark.ts). */
export async function endSignIn(ctx: MutationCtx, email: string): Promise<void> {
  const why = tooMany(email, "sign-in rows");
  for (const allowed of await takeAllOrThrow(ctx.db.query("allowedEmails").withIndex("by_email", (q) => q.eq("email", email)), MOST_ROWS, why)) {
    await ctx.db.delete("allowedEmails", allowed._id);
  }
  await clearSignInLimit(ctx, email, why);
  for (const user of await takeAllOrThrow(ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)), MOST_ROWS, why)) {
    for (const session of await takeAllOrThrow(ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", user._id)), MOST_ROWS, why)) {
      await clearRefreshTokens(ctx, session._id);
      for (const verifier of await takeAllOrThrow(ctx.db.query("authVerifiers").withIndex("sessionId", (q) => q.eq("sessionId", session._id)), MOST_ROWS, why)) {
        await ctx.db.delete("authVerifiers", verifier._id);
      }
      await ctx.db.delete("authSessions", session._id);
    }
    for (const account of await takeAllOrThrow(ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", user._id)), MOST_ROWS, why)) {
      for (const code of await takeAllOrThrow(ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", account._id)), MOST_ROWS, why)) {
        await ctx.db.delete("authVerificationCodes", code._id);
      }
      await clearSignInLimit(ctx, account._id, why);
      await ctx.db.delete("authAccounts", account._id);
    }
    await ctx.db.delete("users", user._id);
  }
}

/** The signed-in person deletes his account (S25.8-S25.11). */
export const deleteAccount = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const email = await callerEmail(ctx);
    const running = await leaguesRunBy(ctx, email);
    const refusal = deleteRefusalOf(running.map((league) => ({ name: league.name, handsOn: league.coCommissionerEmail !== email })));
    if (refusal !== null) refuse(refusal);
    const teams = await takeAllOrThrow(ctx.db.query("teams").withIndex("by_managerEmail", (q) => q.eq("managerEmail", email)), MOST_ROWS, tooMany(email, "teams"));
    for (const team of teams) await leaveTeam(ctx, team, email);
    await endSignIn(ctx, email);
    await eraseEmail(ctx, email);
    return null;
  },
});
