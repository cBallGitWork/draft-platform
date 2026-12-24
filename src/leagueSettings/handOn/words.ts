// What Hand the league on says (#1975; docs/design/approved/settings/1440-league.png), beside the
// League tab's own words (../words.ts). Why the server refused is in convex/shared/leagueAccess.ts.

import { failedWords } from "../../shared/words";

export const handOnTitle = "Hand the league on";
export const handOnToLabel = "To";
export const pickManagerWords = "Pick a manager";
/** Not "commissioner": in a league with none, whoever takes it on runs it only until the draft. */
export const handOnEmailLabel = "Email to hand it to";
export const handItOnWords = "Hand it on";
export const saveFirstWords = "Save or discard first";
/** Its confirm: "You stop running it" only to whoever runs it, never the admin (S01.5, S01.11). */
export const confirmHandOn = (leagueName: string, to: string, runsIt: boolean) =>
  `Hand ${leagueName} to ${to}?${runsIt ? " You stop running it at once, and can't take it back yourself." : ""}`;
/** Only to someone handing on a league he runs, with a team in it. */
export const keepTeamWords = "You keep your team.";
/** What a failed hand-on leaves, live or in the preview. */
export const unchangedHandOnOutcome = "the league wasn't handed on";
export const handOnFailedWords = failedWords(unchangedHandOnOutcome);
