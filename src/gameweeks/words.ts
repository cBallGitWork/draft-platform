// What the gameweeks screen says, in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/gameweeks/leagueGameweeks.ts (`gameweekRefusals`), and reaches the
// screen as is.

import { nextDeadlineWords } from "../admin/words";
import { failedWords } from "../shared/words";
import { gameweekColumn, notUsedWords, scoringStartsWords, THIS_SEASON } from "../shared/when/words";

export const GAMEWEEKS_TITLE = "Gameweeks";

/** The line under the table (the approved picture's; spec/13, Gameweeks). */
export const howTickingWorks =
  "Line-ups, bids, signings and trades stay locked through a gameweek not used. " +
  "A change redraws only head-to-heads not yet played.";

export const gameweekColumns = {
  gameweek: gameweekColumn,
  deadline: { short: "Deadline", long: "Its deadline, when it begins" },
  plays: { short: "Plays", long: "Whether the league plays it" },
} as const;
/** In the Plays column, in place of the tick once the gameweek has begun. The picture's "Begun" is
 *  the Glossary's Avoid word for "under way" (Craig, 18 Nov 2026). */
export const begunWords = "Under way";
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
