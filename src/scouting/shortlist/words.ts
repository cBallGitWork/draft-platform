// What the shortlist says, on Scouting and the player card, in one place for Craig to change in the
// pull request.

import { addToQueueWords, failedWords } from "../../shared/words";

export { noLongerInLeagueWords as goneWords } from "../../shared/words";

export const SHORTLIST_TITLE = "Shortlist";
export const loadingShortlistWords = "Loading your shortlist…";
export const emptyShortlistWords = "No one on your shortlist yet.";

/** The shortlist's list, for screen readers. */
export const shortlistListLabel = "Your shortlist";

/** The one action, on his Scouting panel, his report and his card: once he is on it the button says
 *  so with a tick, and pressing it takes him off, which its spoken name and hover say after the
 *  words it shows (WCAG 2.5.3; S12.14). */
export const addToShortlistWords = "Add to shortlist";
export const shortlistedWords = "Shortlisted";
export const shortlistedGlyph = "✓";
export const removeFromShortlistWords = `${shortlistedWords}: take him off`;
/** A row's cross, for screen readers and the hover. */
export const removeNamedLabel = (name: string) => `Take ${name} off your shortlist`;
/** How many are on it, on its plate. */
export { playersCount as shortlistCountWords } from "../../shared/words";
/** Feeding the draft queue from a row (spec/04; #1100), its label for screen readers, and what it did. */
export { addToQueueWords };
/** The whole list at once (S04.26), in the approved picture's words, and what it did. */
export const addShortlistToQueueWords = "Add the whole shortlist to the queue";
export { shortlistAddedWords } from "../../shared/words";
export const addToQueueNamedLabel = (name: string) => `${addToQueueWords}: ${name}`;
export const queuedWords = (name: string) => `${name} is in your draft queue.`;

export const shortlistChangeFailedWords = failedWords("your shortlist didn't change");
