import { datedSubject } from "../outbound/email";
import { PRODUCT_NAME } from "../shared/product";
import { LINK_WORKS_WORDS } from "./signInEmail";
import { ASKS_PER_HOUR } from "./signInLinks";

// Changing your email (spec/25 S25.5, S25.6): what a manager is told when the ask is refused, and
// the email carrying the link to the new address, in one place for Craig to change.

/** The name the emailed link's token goes under in the Account page's address, which the page
 *  reads back (src/account/paths.ts). */
export const EMAIL_CHANGE_PARAM = "emailChange";

export const emailChangeRefusals = {
  yours: "That's already your email.",
  taken: "That address already has an account here.", // Craig's line, 10 Dec 2026, on #3039
  tooMany: `You've asked for ${ASKS_PER_HOUR} links this hour. Try again later.`,
  paused: "We've sent all the emails we can today. Try again tomorrow.",
  notSent: "The link didn't send. Try again.",
  linkEnded: "That link has run out or been replaced. Ask for a new one below.",
  notYours: "That link is for another account. Sign in with the email that asked for it.",
};

/** The email to the new address. The subject ends with `sentAt` (datedSubject). */
export function emailChangeEmail(url: string, sentAt: number) {
  return {
    subject: datedSubject(`Confirm your new email for ${PRODUCT_NAME}`, sentAt),
    text: [
      `Open this link to sign in to ${PRODUCT_NAME} with this address from now on.`,
      "",
      url,
      "",
      `It ${LINK_WORKS_WORDS}. Until then, you sign in with your old email. If you didn't ask for this, ignore this email.`,
    ].join("\n"),
  };
}

/** The note to the old address once the change is made (S25.6). The subject ends with `sentAt`. */
export function emailChangedNote(sentAt: number) {
  return {
    subject: datedSubject(`Your email for ${PRODUCT_NAME} has changed`, sentAt),
    text: `Your ${PRODUCT_NAME} account now uses a new email. You sign in with that one from now on, and nothing more comes to this address.`,
  };
}
