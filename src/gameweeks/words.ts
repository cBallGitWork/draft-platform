// What the gameweeks screen says, in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/gameweeks/leagueGameweeks.ts (`gameweekRefusals`), and reaches the
// screen as is.

import { failedWords } from "../shared/words";
import { gameweekColumn } from "../shared/when/words";

export const GAMEWEEKS_TITLE = "Gameweeks";

/** The line under the table (the approved picture's; spec/13, Gameweeks). */
export const howTickingWorks =
  "Through a gameweek not used, lineups, waivers, free agency and trades are locked. " +
  "A change redraws only head-to-heads not yet played.";

export const gameweekColumns = {
  gameweek: gameweekColumn,
  deadline: { short: "Deadline", long: "Its deadline, when it begins" },
  plays: { short: "Plays", long: "Whether the league plays it" },
} as const;
/** In the Plays column, in place of the tick once the gameweek has begun. */
export const begunWords = "Begun";
export const noDeadlineWords = "Not known yet";
/** Beside a gameweek's tick: the league's scoring start, and a gameweek not ticked. */
export const scoringStartsWords = "Scoring starts";
export const notUsedWords = "Not used";

/** The This season widget (the approved picture's): what the ticks lead to. */
export const seasonWidgetTitle = "This season";
export const seasonWords = {
  plays: "Plays",
  /** "36 of 38": its gameweeks played of however many the season has (#1618). */
  playsOf: (seasonGameweeks: number) => ` of ${seasonGameweeks}`,
  notUsed: notUsedWords,
  scoringStarts: scoringStartsWords,
  nextDeadline: "Next deadline",
  locks: "Locks",
  none: "None",
  edit: "Edit ›",
} as const;
export const loadingWords = "Loading the gameweeks…";

/** When ticking failed before the server could say why: the connection, or the server itself. */
export const setFailedWords = failedWords("the gameweek wasn't changed");
