// What a trade offer says wherever it shows: Trades' panel and tables, and Mail's trade offer letter
// (#2970). The review rules' names, which League settings offers too, are in ../words.ts.

import { capitalised } from "../../../convex/shared/moments";
import { HOUR_MS } from "../../../convex/shared/time";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import type { Reviewer } from "../../../convex/trades/tradeReviewers";
import { afterLastMatchWords, gameweekShort, whenWords } from "../when/words";
import { commissionerVetoWords, leagueVoteWords } from "../words";

/** An offer's sides and facts. */
export const youGetWords = "You get";
export const youGiveWords = "You give";
export const nobodyWords = "Nobody";
export const noteWords = (note: string) => `“${note}”`;
export const closesWords = "Closes";
export const reviewWords = "Review";

const reviewHours = REVIEW_MS / HOUR_MS;
/** How an accepted offer is reviewed: `byYou` when the manager is the one to accept it. */
export function reviewRuleWords(reviewer: Reviewer | null, byYou: boolean): string {
  const accepter = byYou ? "you" : "they";
  if (reviewer === null) return `None. It goes through once ${accepter} accept`;
  const who = {
    commissioner: commissionerVetoWords,
    coCommissioner: "Co-commissioner can stop trades",
    vote: leagueVoteWords,
  }[reviewer];
  return `${who} for ${reviewHours} hours after ${accepter} accept`;
}

/** When an offer made in the trade deadline's gameweek closes: its last match has no time known
 *  ahead, so it shows in words (Craig, 11 Nov 2026, on #1492). */
export const closesAfterLastMatchWords = (gameweek: number) => capitalised(afterLastMatchWords(gameweek));

/** When an open offer closes unanswered at a known deadline, in its panel; its row shows the time
 *  alone. */
const closesAtWords = (gameweek: number, when: string) => `${gameweekShort(gameweek)} deadline, ${when}`;

/** When an open offer closes unanswered, in its row's short form and its panel's long one: at the
 *  next deadline, or once the trade deadline's gameweek's last match is over; null when no deadline
 *  is left, shown as a greyed dash (#1788). */
export function offerClosesWords(closes: { gameweek: number; at: number | null } | null): { row: string; panel: string } | null {
  if (closes === null) return null;
  if (closes.at === null) {
    const words = closesAfterLastMatchWords(closes.gameweek);
    return { row: words, panel: words };
  }
  const when = whenWords(closes.at);
  return { row: when, panel: closesAtWords(closes.gameweek, when) };
}
