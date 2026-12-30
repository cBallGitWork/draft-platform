import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import { datedSubject, sendEmail } from "../outbound/email";
import { inviteIdIn, linkIdIn } from "../joining/joiningShared";
import { PRODUCT_NAME } from "../shared/product";
import { hoursWords } from "../shared/time";
import { LINK_LIFETIME_MS } from "./signInLimits";

// The sign-in email. Convex Auth calls `sendSignInEmail` once it has made the link, which only an
// ask lets it do (signInLinks.ts).

/** How every sign-in email's subject starts: the release check finds its email by it. */
export const SIGN_IN_SUBJECT_START = `Your link to sign in to ${PRODUCT_NAME}`;

/** What a sign-in link does, as its email and an invite's say it after "It" or "The link". */
export const LINK_WORKS_WORDS = `works once, within ${hoursWords(LINK_LIFETIME_MS)}, on any device`;

/** A newly named commissioner's sign-in link is `/running/<leagueId>`, which names the league for
 *  its email's wording (spec/13 S13.24); as with an invite's, the app has no page there and opens
 *  where `/` does. */
const RUNNING_PATH = "/running";
export const runningPath = (leagueId: string) => `${RUNNING_PATH}/${leagueId}`;

/** Wording for Craig to change in the pull request (spec/02). */
export function signInEmail(url: string, sentAt = Date.now()) {
  return {
    subject: datedSubject(SIGN_IN_SUBJECT_START, sentAt),
    text: [
      `Here is your link to sign in to ${PRODUCT_NAME}:`,
      "",
      url,
      "",
      `It ${LINK_WORKS_WORDS}. If you didn't ask for it, you can ignore this email.`,
    ].join("\n"),
  };
}

/** A newly named commissioner's first email, which says which league they're running before the
 *  link (spec/13 S13.24). */
export function commissionerEmail(url: string, leagueName: string, sentAt: number) {
  return {
    subject: datedSubject(`You're running ${leagueName} on ${PRODUCT_NAME}`, sentAt),
    text: [
      `You're running ${leagueName} on ${PRODUCT_NAME}: you've been made its commissioner.`,
      "Here is your link to sign in:",
      "",
      url,
      "",
      `It ${LINK_WORKS_WORDS}.`,
    ].join("\n"),
  };
}

/** Convex Auth's `sendVerificationRequest`, which it hands its action's `ctx` too: an invite's
 *  link goes in the invite's own email (#73), a new commissioner's in theirs (S13.24). */
export async function sendSignInEmail({ identifier, url }: { identifier: string; url: string }, ctx?: ActionCtx) {
  const sentAt = Date.now();
  await sendEmail(identifier, await wordsFor(url, sentAt, ctx));
}

async function wordsFor(url: string, sentAt: number, ctx?: ActionCtx) {
  const inviteId = inviteIdIn(url);
  if (ctx && inviteId) return await ctx.runQuery(internal.joining.invites.emailWords, { inviteId, url, sentAt });
  const leagueId = linkIdIn(url, RUNNING_PATH);
  if (ctx && leagueId) return await ctx.runQuery(internal.leagues.leagues.commissionerEmailWords, { leagueId, url, sentAt });
  return signInEmail(url, sentAt);
}
