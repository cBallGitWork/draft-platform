// The League tab's words: most teams and who runs the league.

import { failedWords } from "../../shared/words";
import { orderSavedWords } from "../draftOrder/words";

/** The League tab (#1975; docs/design/approved/settings/1440-league.png), for whoever runs the
 *  league: most teams and who runs it, saved at once, not from the next gameweek. */
export const leagueTitle = "League";
export const maxTeamsLabel = "Most teams";
export const teamsNowWords = (teams: number) => `${teams} ${teams === 1 ? "team" : "teams"} now`;
export const commissionerLabel = "Commissioner";
export const coCommissionerLabel = "Co-commissioner";
export const coCommissionerHint = "Runs the league with you, but can't delete it or choose who runs it.";
/** No co-commissioner, or no one running a league with no commissioner once its draft starts. */
export const nobodyWords = "Nobody";
/** A manager in the co-commissioner picker: "Priya Nair, Rovers XI". */
export const managerChoiceWords = (name: string, teamName: string) => `${name}, ${teamName}`;
export const byEmailWords = "Someone else, by email";
export const coCommissionerEmailLabel = "Co-commissioner's email";
/** In a league with no commissioner, in place of the Commissioner and Co-commissioner rows (S01.1). */
export const runByLabel = "Run by";
export const runByWords = (name: string) => `${name}, until the draft starts`;
/** The League tab's bar once its changes are saved, as Draft order says it. */
export const leagueSavedWords = orderSavedWords;
export const runnersLoadingWords = "Loading who runs the league…";
export const unchangedMaxTeamsOutcome = "the team limit didn't change";
export const maxTeamsFailedWords = failedWords(unchangedMaxTeamsOutcome);
export const unchangedCoCommissionerOutcome = "the co-commissioner didn't change";
export const coCommissionerFailedWords = failedWords(unchangedCoCommissionerOutcome);
