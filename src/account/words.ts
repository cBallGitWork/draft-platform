// What the Account page says (spec/25), in one place for Craig to change. Why the server refused a
// name is in convex/signIn/displayNameWords.ts, and reaches the screen as is.

import { failedWords } from "../shared/words";

/** The page the top bar's link opens, and the link, named for it. */
export const ACCOUNT_TITLE = "Account";
export const accountLinkWords = ACCOUNT_TITLE;
export const displayNameLabel = "Your name";
export const displayNameHint = "What everyone in your leagues sees, in every league you're in.";
export const saveNameWords = "Save";
export const nameSavedWords = "Saved.";
/** What a change that failed left, and what the preview's change leaves. */
export const nameNotChangedWords = "your name wasn't changed";
/** When a change failed before the server could say why: the connection, or the server itself. */
export const nameChangeFailedWords = failedWords(nameNotChangedWords);
