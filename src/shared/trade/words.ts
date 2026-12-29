// What a trade offer says wherever it shows: Trades' panel and tables, and Mail's trade offer letter
// (#2970). The review rules' names, which League settings offers too, are in ../words.ts.

import { capitalised } from "../../../convex/shared/moments";
import { hoursWords } from "../../../convex/shared/time";
import { draftFirst, type DraftCloses } from "../../../convex/trades/draftCloses";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import type { OfferClose } from "../../../convex/trades/tradeShut";
import type { Reviewer } from "../../../convex/trades/tradeReviewers";
import { afterLastMatchWords, gameweekShort, whenWords } from "../when/words";
import { commissionerVetoWords, leagueVoteWords } from "../words";

/** An offer's sides and facts. */
export const youGetWords = "You get";
export const youGiveWords = "You give";
export const nobodyWords = "Nobody";
/** Beside a man on Trades, in a squad or an offer, who has left the Premier League (S12.4). */
export { noLongerInLeagueWords as goneWords } from "../words";
export const noteWords = (note: string) => `“${note}”`;
export const closesWords = "Closes";
export const reviewWords = "Review";

/** How an accepted offer is reviewed: `byYou` when the manager is the one to accept it. */
export function reviewRuleWords(reviewer: Reviewer | null, byYou: boolean): string {
  const accepter = byYou ? "you" : "they";
  if (reviewer === null) return `None. It goes through once ${accepter} accept`;
  const who = {
    commissioner: commissionerVetoWords,
    coCommissioner: "Co-commissioner can stop trades",
    vote: leagueVoteWords,
  }[reviewer];
  return `${who} for ${hoursWords(REVIEW_MS)} after ${accepter} accept`;
}

/** When an offer made in the trade deadline's gameweek closes: its last match has no time known
 *  ahead, so it shows in words (Craig, 11 Nov 2026, on #1492). */
export const closesAfterLastMatchWords = (gameweek: number) => capitalised(afterLastMatchWords(gameweek));

/** When an open offer closes unanswered at a known deadline, in its panel; its row shows the time
 *  alone. */
const closesAtWords = (gameweek: number, when: string) => `${gameweekShort(gameweek)} deadline, ${when}`;

/** A pick trade closes when the draft starts (S04.4, #4451): at a time, or with no date set. */
const draftStartsWords = "When the draft starts";
const draftStartsAtWords = (when: string) => `${draftStartsWords}, ${when}`;
const orDraftStartsWords = (words: string) => `${words}, or when the draft starts`;

/** When a pick trade in review closes: when its review ends at `endsAt`, unless its draft's start
 *  comes first, or may, with no date set (S04.4, #4451). */
export function reviewClosesWords(endsAt: number, draft: DraftCloses): { row: string; panel: string } {
  const first = draftFirst(draft, endsAt);
  if (first === null) {
    const when = whenWords(endsAt);
    return { row: when, panel: when };
  }
  if (first === "unset") {
    const words = orDraftStartsWords(whenWords(endsAt));
    return { row: words, panel: words };
  }
  return { row: whenWords(first), panel: draftStartsAtWords(whenWords(first)) };
}

/** When an open offer closes unanswered, in its row's short form and its panel's long one: at the
 *  next deadline, or once the trade deadline's gameweek's last match is over; a pick trade when the
 *  draft starts, if that comes first or may (S04.4); null when no deadline is left, shown as a
 *  greyed dash (#1788). */
export function offerClosesWords(closes: OfferClose): { row: string; panel: string } | null {
  if (closes === null) return null;
  if ("draftStartsAt" in closes) {
    if (closes.draftStartsAt === null) return { row: draftStartsWords, panel: draftStartsWords };
    const when = whenWords(closes.draftStartsAt);
    return { row: when, panel: draftStartsAtWords(when) };
  }
  const or = (words: string) => (closes.orDraftStart === true ? orDraftStartsWords(words) : words);
  if (closes.at === null) {
    const words = or(closesAfterLastMatchWords(closes.gameweek));
    return { row: words, panel: words };
  }
  const when = whenWords(closes.at);
  return { row: or(when), panel: or(closesAtWords(closes.gameweek, when)) };
}
