import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { siteUrl } from "../outbound/email";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { adminEmail } from "./allowedEmails";
import { TEST_SIGN_IN_LIFETIME_MS } from "./testManager";

// The admin's own way in to staging, which emails nobody (spec/20 S20.51): `npm run staging`
// (scripts/staging.mjs) asks for a sign-in link and opens it, so it is never shown. It is Convex
// Auth's ordinary link, kept hashed, and signs in as an emailed one does. Nobody without the
// deployment's own access can run this, and without the test-only setting, as on live, it refuses.

/** The provider an emailed link comes from (convex/auth.ts), by Convex Auth's own name for it. */
export const EMAIL_PROVIDER = "resend";

/** A link that signs a browser in as the admin, once and within a minute. */
export const make = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx): Promise<string> => {
    refuseUnlessE2E();
    const email = adminEmail();
    const code = crypto.randomUUID();
    const now = Date.now();
    // Convex Auth makes a link only for an ask let through (signInLinks.ts `claimAsk`). This one is
    // gone again at once, so it takes none of the admin's asks an hour.
    const askId = await ctx.db.insert("signInAsks", { email, askedAt: now, listed: true });
    await ctx.runMutation(internal.auth.store, {
      args: { type: "createVerificationCode", provider: EMAIL_PROVIDER, email, code, expirationTime: now + TEST_SIGN_IN_LIFETIME_MS, allowExtraProviders: false },
    });
    await ctx.db.delete("signInAsks", askId);
    return `${siteUrl()}/?${new URLSearchParams({ code })}`;
  },
});
