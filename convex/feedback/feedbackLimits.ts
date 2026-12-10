// Feedback's fixed limits, with no imports, so the screens can read them too. FEEDBACK_MAX and
// FEEDBACK_SHOWN are Claude's choice, not yet Craig's; FEEDBACK_A_DAY is Craig's.

/** How long one piece of feedback may be. Long enough for a bug report with the steps that led to
 *  it (a letter to the league has the same room, mail/mailLimits.ts), short enough that the
 *  admin's list stays readable and no one message can grow a row without end. */
export const FEEDBACK_MAX = 2000;
/** The most pieces of feedback the admin's list shows, newest first; past it, the list says so. */
export const FEEDBACK_SHOWN = 100;
/** The most messages one person may send the admin in a day, counted over the last 24 hours (S15.7;
 *  Craig, 13 Nov 2026, on #395: "5 a day"). */
export const FEEDBACK_A_DAY = 5;
/** The longest page address a report keeps (#2880); past it the address is cut. Claude's choice,
 *  well past any address the site makes. */
export const FEEDBACK_PAGE_MAX = 500;
/** The most reports one of the lead's reads hands over (#2880); the rest wait for its next pass,
 *  half an hour on. Claude's choice. */
export const FEEDBACK_COPIED_A_PASS = 20;
/** The most teams a report names for whoever sent it (#2880). Claude's choice. */
export const FEEDBACK_TEAMS_NAMED = 10;
