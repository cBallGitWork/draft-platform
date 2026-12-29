import { DAY_MS } from "../shared/time";

// Trades' fixed numbers, pure, so the screens' words read them rather than retype them
// (ARCHITECTURE.md, Where code lives, rule 2): the files that use them, tradeReview.ts and
// tradeOffers.ts, load the server.

/** How long a review lasts (spec/08: "24 hours"). Craig's answer, so a constant. */
export const REVIEW_MS = DAY_MS;

/** The longest note an offer carries: Claude's sizing for "a one-line note". */
export const NOTE_MOST = 140;

/** What a note over `NOTE_MOST` hears: the server's refusal, and the line by New offer's box (#4515). */
export const noteTooLongWords = `A note is up to ${NOTE_MOST} characters.`;

/** The most open offers one team has made at once, so no team can pile up enough to stop the
 *  league's trades and waivers (Craig, 11 Nov 2026, #1609: "50 open offers"). Craig's answer, so a
 *  constant. */
export const OFFERS_PER_TEAM_MOST = 50;
