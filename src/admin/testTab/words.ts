import { fullTimeWords } from "../testGameweek/words";
import { gameweekWords, nextDeadlineWords, whenWords } from "../../shared/when/words";

/** The Test tab's three panels, on staging only (spec/20 S20.25, S20.26; #3081); the third is titled by its league. */
export const everyLeagueTitle = "Every league";
export const leaguesTitle = "Leagues";
export const leagueColumns = {
  league: { short: "League", long: "League" },
  bots: { short: "Bots", long: "Bots" },
} as const;
export const testGameweekLabel = "Gameweek";
export const testDeadlineLabel = "Deadline";
export const setDeadlineWords = "Set deadline";
/** What setting it moves (Craig, 10 Dec 2026, on #3081): the time is the 15-minute deadline's. */
export const setDeadlineHint = "Moves that gameweek's kick-offs too. The next football sync can move them back.";
export const deadlineSetWords = (gameweek: number) => `${gameweekWords(gameweek)}'s deadline is set.`;
/** Moving on to the next deadline (#3082): every league's, as the whole gameweek moves. */
export { nextDeadlineWords };
export const nextDeadlineHint = `Locks line-ups. Only ${fullTimeWords} can end it after that.`;
export const nextDeadlineAsked = { question: "Lock line-ups in every league now? It moves the kick-offs too, and can't be undone.", yes: "Lock them" };
export const nextDeadlineDoneWords = (gameweek: number) => `${gameweekWords(gameweek)}: line-ups locked.`;
/** Resetting a league to before its draft (S20.26; #3074): what goes and what stays is Craig's. */
export const resetLeagueWords = "Reset to before the draft";
export const resetLeagueHint = "Deletes squads, picks, line-ups, results, bids and trades.";
export const resetLeagueAsked = (league: string) => ({
  question: `Reset ${league}? This deletes its squads, picks, line-ups, results, bids and trades, and can't be undone. Managers and settings stay.`,
  yes: "Reset it",
});
export const noTestLeaguesWords = "No leagues yet.";
export const moreTestLeaguesWords = "More leagues not shown.";
/** Where the bots were read for only some leagues, so a league can show none it has. */
export const moreBotsWords = "Bots not shown for some leagues.";
export const leagueResetWords = (league: string) => `${league} is back to before its draft.`;
/** Running one league's waivers as at its next run time (#3083). */
export const nextWaiverRunWords = "Settle bids";
export const nextWaiverRunHint = "Releases free agents too if a deadline comes first.";
export const nextWaiverRunDoneWords = (at: number | null) =>
  at === null ? "This league has no settle times. Nothing settled." : `Bids settling as at ${whenWords(at)}. Results in a moment.`;
/** Where test mode is off, as on the live site. */
export const testModeOffWords = "Test mode is off on this site.";
