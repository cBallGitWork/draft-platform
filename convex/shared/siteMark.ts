/** The character the site's marks in a letter sit between (`letterMoments.ts`), which no keyboard
 *  types, so typed text never keeps it (`unmarked` in `typedText.ts`) and nothing typed reads as a
 *  mark (Craig, 10 Dec 2026, on #3133: "block it"). It has a file of its own with no imports, so
 *  the browser's preview, which loads `letterMoments.ts`, never loads the server's code that
 *  `typedText.ts` reaches. */
export const SITE_MARK = "";

/** The mark a letter holds for the person with `email`, told as their name when it is read
 *  (`letterMoments.ts`); here so moving an email (`emailMove.ts`) rewrites it without reaching into Mail. */
export const personMark = (email: string) => `${SITE_MARK}${email}${SITE_MARK}`;

/** What each saved place that held a deleted account's email holds instead, the same in every
 *  table (spec/25 S25.11; `emailErase.ts`). It has no @, so it is never a person's address. */
export const ERASED_EMAIL = "erased";
