import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { EMAIL_PROVIDER } from "../signIn/adminLink";
import { normaliseEmail } from "../signIn/allowedEmails";

// "A link after an hour" (spec/02 S02.2; #2289): a throwaway server's clock can't be moved, so an e2e
// test ends an email's unopened sign-in links here, as their hour running out would, and then opens one.

/** The most unopened links one email can hold: three an hour, kept a week at most. */
const MOST_LINKS = 600;

/** Ends every unopened sign-in link to `email`, as an hour passing would, and says how many it ended. */
export const expireSignInLinks = internalMutation({
  args: { email: v.string() },
  returns: v.number(),
  handler: async (ctx, { email }) => {
    refuseUnlessE2E();
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) => q.eq("provider", EMAIL_PROVIDER).eq("providerAccountId", normaliseEmail(email)))
      .unique();
    if (account === null) throw new Error(`${email} has never been sent a sign-in link`);
    const links = await takeAllOrThrow(
      ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", account._id)),
      MOST_LINKS,
      `${email} holds more than ${MOST_LINKS} sign-in links`,
    );
    const ended = Date.now() - 1;
    for (const link of links) await ctx.db.patch("authVerificationCodes", link._id, { expirationTime: ended });
    return links.length;
  },
});
