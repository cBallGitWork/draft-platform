// What the co-commissioner's Step down says (S25.10; docs/design/approved/settings/
// 1440-league-co-commissioner.png), beside the League tab's own words (../words.ts). Why the server
// refused is in convex/shared/leagueAccess.ts.

import { failedWords } from "../../shared/words";

export const stepDownWords = "Step down";
/** "You keep your team." (../handOn/words.ts) follows it, only for someone with one. */
export const stepDownHint = "You stop running the league at once.";
export const confirmStepDown = (leagueName: string) => `Step down as co-commissioner of ${leagueName}?`;
/** What a failed step-down leaves, live or in the preview. */
export const unchangedStepDownOutcome = "you're still co-commissioner";
export const stepDownFailedWords = failedWords(unchangedStepDownOutcome);
