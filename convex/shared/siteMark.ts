/** The character the site's marks in a letter sit between (`letterMoments.ts`), which no keyboard
 *  types, so typed text never keeps it (`unmarked` in `typedText.ts`) and nothing typed reads as a
 *  mark (Craig, 10 Dec 2026, on #3133: "block it"). It has a file of its own with no imports, so
 *  the browser's preview, which loads `letterMoments.ts`, never loads the server's code that
 *  `typedText.ts` reaches. */
export const SITE_MARK = "";
