// The Trades tab's words: who reviews an accepted trade, and the trade deadline.

import type { TradeReview } from "../../../convex/rules/leagueRulesShape";
import { capitalised } from "../../../convex/shared/moments";
import { hoursWords } from "../../../convex/shared/time";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { afterLastMatchWords } from "../../shared/when/words";
import { commissionerVetoWords, leagueVoteWords } from "../../shared/words";

export const tradesTitle = "Trades";
export const tradeReviewLabel = "An accepted trade is reviewed by";
/** The Trades tab's rows, the approved picture's short labels. */
export const tradeReviewRowLabel = "Review";
export const tradeDeadlineRowLabel = "Trade deadline";
export const tradeReviewWords: Record<TradeReview, string> = {
  none: "No one",
  veto: commissionerVetoWords,
  vote: leagueVoteWords,
};
/** What the chosen review does (the approved picture; spec/08, Trades, and Craig's answers on #383,
 *  31 Oct and 6 Nov 2026). */
export const tradeReviewHints: Record<TradeReview, string> = {
  none: "An accepted trade goes through at once.",
  veto: `Once it's accepted, only the commissioner can stop it, and they have ${hoursWords(REVIEW_MS)} to do it. A trade the commissioner is in goes to the co-commissioner, or to a vote if there isn't one.`,
  vote: `Once it's accepted, the other managers have ${hoursWords(REVIEW_MS)} to vote. It's blocked only if most managers still playing vote against it.`,
};
export const tradeDeadlineWords = "A trade deadline";
/** The Trade deadline line as 1440-trades.png has it: a tick, "No trades after", the gameweek. */
export const tradeDeadlineAfterWords = "No trades after";
/** In the deadline's place on the league's Rules while there is none (S03.18). */
export const noTradeDeadlineWords = "None";
export const tradeDeadlineLabel = "No trades after gameweek";
/** Craig, 6 Nov 2026, on #383. */
export const tradeDeadlineHint = (gameweek: number) => `${capitalised(afterLastMatchWords(gameweek))}, open offers close. A trade already in review still finishes.`;
export const blankTradeDeadlineWords = "The trade deadline has no gameweek. Choose one, or turn the deadline off, then save.";
