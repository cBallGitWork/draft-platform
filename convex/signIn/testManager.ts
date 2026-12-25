import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { testModeOn } from "../shared/e2eGate";
import { refuse } from "../shared/leagueAccess";
import { isTestManager } from "../shared/testManagers";
import { MINUTE_MS } from "../shared/time";
import { userByEmail } from "./allowedEmails";
import { TEST_MANAGER_PROVIDER } from "./testManagerProvider";
import { notATestManager } from "./testManagerWords";

// Signing in as a seeded bot (spec/20 S20.28; #3088): the admin asks for a token
// (admin/testLeague.ts `signInAs`) and a new tab redeems it. It works once, for a minute, and for a
// seeded bot alone, checked as it is made and again as it is used. The live site registers the
// provider too, but with the test-only setting off it answers nothing and reads nothing. Every
// refused token gets the same answer: no sign-in. A token is never logged.

/** How long a token works for (Craig, 23 Dec 2026, on #3088). */
export const TEST_SIGN_IN_LIFETIME_MS = MINUTE_MS;

/** A token that signs a browser in as the bot who manages `team`, forgotten once it ends. */
export async function mintTestSignIn(ctx: MutationCtx, team: Doc<"teams"> | null): Promise<string> {
  const email = team?.managerEmail;
  const user = email !== undefined && isTestManager(email) ? await userByEmail(ctx, email) : null;
  if (user === null) return refuse(notATestManager);
  const token = crypto.randomUUID();
  const signInId = await ctx.db.insert("testSignIns", { userId: user._id, token, expiresAt: Date.now() + TEST_SIGN_IN_LIFETIME_MS });
  await ctx.scheduler.runAfter(TEST_SIGN_IN_LIFETIME_MS, internal.signIn.testManager.forget, { signInId });
  return token;
}

/** The bot `token` signs in, its row deleted so it works once; null for any that doesn't. */
export const redeem = internalMutation({
  args: { token: v.string() },
  returns: v.union(v.null(), v.id("users")),
  handler: async (ctx, { token }) => {
    if (!testModeOn()) return null;
    const signIn = await ctx.db
      .query("testSignIns")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (signIn === null) return null;
    await ctx.db.delete("testSignIns", signIn._id);
    if (Date.now() >= signIn.expiresAt) return null;
    const user = await ctx.db.get("users", signIn.userId);
    return isTestManager(user?.email) ? signIn.userId : null;
  },
});

/** Deletes a token never used, once it has ended. */
export const forget = internalMutation({
  args: { signInId: v.id("testSignIns") },
  returns: v.null(),
  handler: async (ctx, { signInId }) => {
    if ((await ctx.db.get("testSignIns", signInId)) !== null) await ctx.db.delete("testSignIns", signInId);
    return null;
  },
});

export const TestManager = ConvexCredentials<DataModel>({
  id: TEST_MANAGER_PROVIDER,
  authorize: async ({ token }, ctx): Promise<{ userId: Id<"users"> } | null> => {
    if (typeof token !== "string") return null;
    const userId = await ctx.runMutation(internal.signIn.testManager.redeem, { token });
    return userId === null ? null : { userId };
  },
});
