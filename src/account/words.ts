// What the Account page says (spec/25), in one place for Craig to change. Why the server refused a
// name is in convex/signIn/displayNameWords.ts, and why an account can't be deleted in
// convex/signIn/accountWords.ts; both reach the screen as they are.

import type { SwitchableEmail } from "../../convex/signIn/emailSwitches";
import { confirmDeleteWords } from "../shared/controls/words";
import { awayModeWords, failedWords } from "../shared/words";

/** The page the top bar's link opens, and the link, named for it. */
export const ACCOUNT_TITLE = "Account";
export const accountLinkWords = ACCOUNT_TITLE;
/** The panel holding his name and his email. */
export const youTitle = "You";
export const displayNameLabel = "Display name";
export const displayNameHint = "Shown in all your leagues";
export const saveNameWords = "Save name";
export const nameSavedWords = "Name saved.";
/** His email, and asking to move to a new one (S25.5, S25.6). */
export const emailLabel = "Email";
export const changeEmailWords = "Change email";
export const changeEmailHint = "We'll send a link to the new one";
export const newEmailLabel = "New email";
export const sendLinkWords = "Send link";
export const linkSentWords = (email: string) => `Link sent to ${email}. Your email changes when you open it.`;
/** Once the link is opened (S25.6): the email above is the new one. */
export const emailChangedWords = "Email changed. Sign in with this one from now on.";
/** What an ask that failed left, and what the preview's ask leaves. */
export const emailNotChangedWords = "your email wasn't changed";
export const emailChangeFailedWords = failedWords(emailNotChangedWords);
/** The emails he can switch off (S25.4), each by name and then what it is; under them, that every
 *  other one always goes. */
export const emailsTitle = "Emails";
export const emailSwitchWords: Record<SwitchableEmail, { name: string; what: string }> = {
  onTheClock: { name: "You're on the clock", what: "when it's your pick in the draft" },
  waiverResults: { name: "When your bids settle", what: "who you got, and who you missed" },
};
export const otherEmailsWords = "Everything else, such as your invites and trade offers, always comes.";
/** What a switch that failed left, and what the preview's switch leaves. */
export const emailNotSwitchedWords = "your email setting wasn't changed";
export const switchFailedWords = failedWords(emailNotSwitchedWords);
/** What a change that failed left, and what the preview's change leaves. */
export const nameNotChangedWords = "your name wasn't changed";
/** When a change failed before the server could say why: the connection, or the server itself. */
export const nameChangeFailedWords = failedWords(nameNotChangedWords);
/** Deleting the account (S25.8-S25.11): what happens to his teams and letters, then two "are you
 *  sure"s. */
const deleteAccountTitle = "Delete account";
export const deleteAccountWords = {
  title: deleteAccountTitle,
  open: deleteAccountTitle,
  what: `Your team stays in each league, in ${awayModeWords} until a new manager takes over. Letters that named you will say Caretaker.`,
  first: { question: "Delete your account?", yes: "Yes", no: "No" },
  second: { question: "Really delete it? You can't get it back.", ...confirmDeleteWords },
};
/** What a delete that failed left, and what the preview's delete leaves. */
export const accountNotDeletedWords = "your account wasn't deleted";
export const deleteFailedWords = failedWords(accountNotDeletedWords);
