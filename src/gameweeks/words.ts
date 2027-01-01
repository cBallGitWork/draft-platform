// What the gameweeks screen says, in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/gameweeks/leagueGameweeks.ts (`gameweekRefusals`), and reaches the
// screen as is.

import { waiversLockedWords } from "../../convex/waivers/runNowWords";
import { BIDS_SETTLE_TITLE, BIDS_TITLE, bidsWord, failedWords } from "../shared/words";
import { gameweekColumn, nextDeadlineWords, notUsedWords, scoringStartsWords, THIS_SEASON } from "../shared/when/words";

export const GAMEWEEKS_TITLE = "Gameweeks";

/** The line under the table (the approved picture's; spec/13, Gameweeks). */
export const howTickingWorks =
  "Skip a gameweek and nobody scores in it. Line-ups, bids, signings and trades carry on as normal. " +
  "A change redraws only head-to-heads not yet played.";

export const gameweekColumns = {
  gameweek: gameweekColumn,
  deadline: { short: "Deadline", long: "Its deadline, when it begins" },
  plays: { short: "Plays", long: "Whether the league plays it" },
} as const;
/** In the Plays column, in place of the tick once the gameweek has begun. The picture's "Begun" is
 *  the Glossary's Avoid word for "under way" (Craig, 18 Nov 2026). */
export const begunWords = "Under way";
/** The same place once it is over, the Glossary's word for a final gameweek. */
export const playedWords = "Played";
export const noDeadlineWords = "Not known yet";
/** Beside a gameweek's tick: the league's scoring start, and a gameweek not ticked. */
export { notUsedWords, scoringStartsWords };

/** The This season widget (the approved picture's): what the ticks lead to. */
export const seasonWidgetTitle = THIS_SEASON;
export const seasonWords = {
  plays: "Plays",
  /** "36 of 38": its gameweeks played of however many the season has (#1618). */
  playsOf: (seasonGameweeks: number) => ` of ${seasonGameweeks}`,
  notUsed: notUsedWords,
  scoringStarts: scoringStartsWords,
  nextDeadline: nextDeadlineWords,
  /** The picture's "Locks in"; the Glossary says "deadline", never "locks", and the countdown says
   *  "in 4d 1h" itself. */
  locks: "Countdown",
  none: "None",
  edit: "Edit ›",
} as const;
export const loadingWords = "Loading the gameweeks…";

/** When ticking failed before the server could say why: the connection, or the server itself. */
export const setFailedWords = failedWords("the gameweek wasn't changed");

/** The Waivers panel (the approved picture's; spec/08 `S08.31`, Craig's answers on #2865), in the
 *  Glossary's words since 1 Jan 2027 (#5091): bids that settle, only the button saying waivers. The
 *  greyed button's line is the server's own refusal in the lock (convex/waivers/runNowWords.ts). */
export const waiversPanelTitle = BIDS_TITLE;
/** The panel's facts above the button: free agency's state, when bids next settle and how many would
 *  settle now. */
export const waiversFactWords = {
  freeAgency: "Free agency",
  freeAgencyStates: { closed: "Closed", open: "Open", locked: "Locked" },
  nextRun: BIDS_SETTLE_TITLE,
  claimsDue: "Bids due",
  /** Beside the count: My team's Transactions on every team's claims (Craig, 24 Dec 2026, on #3405). */
  seeThem: "See them ›",
} as const;
export const runNowWords = {
  button: "Run waivers now",
  line: "Opens free agency. Can't be undone.",
  confirm: (claims: number) =>
    claims === 0
      ? "Run waivers now? There are no bids to settle."
      : `Run waivers now? ${claims} ${bidsWord(claims)} will settle and managers will be told in Mail.`,
  yes: "Run them",
  no: "Cancel",
  locked: waiversLockedWords,
} as const;
/** When Run waivers now failed before the server could say why. */
export const runNowFailedWords = failedWords("the bids didn't settle");
