import { gameweekWords, nextDeadlineWords, whenWords } from "../../shared/when/words";

/** Test mode's panel, on staging only (spec/20 S20.25, S20.26; #3081). */
export const testModeTitle = "Test mode";
export const testGameweekLabel = "Gameweek";
export const testDeadlineLabel = "Deadline";
export const setDeadlineWords = "Set deadline";
/** What setting it moves (Craig, 10 Dec 2026, on #3081): the time is the 15-minute deadline's. */
export const setDeadlineHint = "Moves the gameweek's kick-offs and every league's deadline. The next football sync can move them back.";
export const deadlineSetWords = (gameweek: number) => `${gameweekWords(gameweek)}'s deadline is set.`;
/** Moving on to the next deadline (#3082): every league's, as the whole gameweek moves. */
export { nextDeadlineWords };
export const nextDeadlineAsked = { question: "Lock line-ups in every league now? It moves the kick-offs too, and can't be undone.", yes: "Lock them" };
export const nextDeadlineDoneWords = (gameweek: number) => `${gameweekWords(gameweek)}: line-ups locked.`;
/** Resetting a league to before its draft (S20.26; #3074): what goes and what stays is Craig's. */
export const resetLeagueTitle = "Reset a league";
/** Test mode's league pickers' label: the reset's and the next waiver run's (#3083). */
export const testLeagueLabel = "League";
export const resetLeagueWords = "Reset to before the draft";
export const resetLeagueAsked = (league: string) => ({
  question: `Reset ${league}? This deletes its squads, picks, line-ups, results, bids and trades, and can't be undone. Managers and settings stay.`,
  yes: "Reset it",
});
export const noTestLeaguesWords = "No leagues to reset.";
export const moreTestLeaguesWords = "More leagues not shown.";
export const leagueResetWords = (league: string) => `${league} is back to before its draft.`;
/** Running one league's waivers as at its next run time (#3083). */
export const nextWaiverRunWords = "Settle bids";
export const nextWaiverRunHint = "Settles the league's next bids now. If a deadline comes first, its free agents are released too.";
export const nextWaiverRunDoneWords = (at: number | null) =>
  at === null ? "This league has no settle times. Nothing settled." : `Bids settling as at ${whenWords(at)}. Results in a moment.`;
/** Where test mode is off, as on the live site. */
export const testModeOffWords = "Test mode is off on this site.";
