// The Matchups tab's words (its address keeps "fixtures"): the format, the table and the scoring start.

import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import type { DoubleGameweekRule } from "../../../convex/scoring/values";
import type { TieBreak } from "../../../convex/table/standings";
import { noNumberWords } from "../../rules/words";
import { failedWords, notSetWords, pointsAgainstWords, pointsForWords } from "../../shared/words";

/** The first tab, the league's head-to-heads (Craig, 24 Dec 2026, on #3353); its address keeps "fixtures". */
export const fixturesTitle = "Matchups";
/** The Matchups tab's way to the Table page, where the commissioner swaps matchups (spec/01 `S01.15`). */
export const swapMatchupsWords = "Swap matchups ›";
export const gamesLabel = "Games a gameweek";
export const gamesUnit = (games: number) => `${games === 1 ? "head-to-head" : "head-to-heads"} per team`;
export const blankGamesWords = noNumberWords(gamesLabel);
/** The format (spec/03, S03.1): its lock, and why, is said again by the server's refusal. */
export const formatLabel = "Format";
export const formatWords: Record<LeagueRules["format"], string> = { headToHead: "Head-to-head", totalPoints: "Total points" };
export const formatHint = "Locked once the first scored gameweek begins, so the table means the same all season.";
/** spec/03: both matches count by default. */
export const doubleGameweekLabel = "Double gameweeks";
export const doubleGameweekWords: Record<DoubleGameweekRule, string> = { bothMatches: "Both matches count", bestMatch: "Best match" };
/** The deadline (spec/03, S03.3). */
export const deadlineLabel = "Deadline";
export const deadlineUnit = "minutes before the gameweek's first kick-off";
export const blankDeadlineWords = noNumberWords(deadlineLabel);

/** The table's tie-breaks, whose order the commissioner changes (spec/03, S03.2). */
export const tableTitle = "Table";
export const tieBreaksLabel = "Tie-breaks, in order";
export const tieBreakWords: Record<TieBreak, string> = { pointsFor: pointsForWords, headToHead: formatWords.headToHead, pointsAgainst: pointsAgainstWords };

/** The scoring start (spec/04, After the draft; Craig, 5 Nov 2026, on #1097), on Matchups (#1190),
 *  saved at once, apart from the settings' Save, as it isn't one of the league's rules rows. */
export const scoringStartLabel = "Scoring starts in";
export const scoringStartHint = "Earlier gameweeks score nothing and have no head-to-heads.";
/** The picker's choice while none is set. */
export const noScoringStartWords = notSetWords;
export const noScoringStartHint = "Not set. Every ticked gameweek scores.";
/** The hints while the league is still to draft: no gameweek scores or fixes the start (S04.53). */
export const noScoringStartToDraftHint = "Not set. Nothing scores before the draft. When it ends, this is set to the next gameweek.";
export const scoringStartToDraftFixedAfter = (deadline: string) => `Fixed after ${deadline}, if the draft is over by then.`;
export const scoringStartToDraftPassedWords = (deadline: string) => `Its deadline, ${deadline}, has passed. When the draft ends, this is set to the next gameweek.`;
export const scoringStartFixedAfter = (deadline: string) => `Fixed after ${deadline}.`;
export const scoringStartFixedWords = (deadline: string) => `Fixed. Its deadline, ${deadline}, has passed.`;
/** None set in a league that has already scored a gameweek, so none set is fixed (#1588). */
export const seasonBegunStartHint = "Fixed. The league has scored a gameweek already, so every ticked gameweek scores.";
export const noScoringStartChoicesWords = "Nothing to choose. No ticked gameweek ahead has a known deadline yet.";
export const scoringStartLoadingWords = "Loading the scoring start…";
/** What a failed change leaves, live or in the preview. */
export const unchangedStartOutcome = "the scoring start didn't change";
export const scoringStartFailedWords = failedWords(unchangedStartOutcome);
