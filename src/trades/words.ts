// What Trades says (#383; docs/design/approved/trades), in one place for Craig to change in the
// pull request.

import { pickWords } from "../../convex/mail/tradeLetterWords";
import { NOTE_MOST, noteTooLongWords } from "../../convex/trades/tradeLimits";
import { changeFailedWords, leagueVoteWords, seasonPointsHead } from "../shared/words";
import { youGetWords, youGiveWords, closesWords, nobodyWords } from "../shared/trade/words";
import type { Id } from "../../convex/_generated/dataModel";
import { shutWords, type TradesShut } from "../../convex/trades/tradeShutWords";
import type { ClosedOffer, Reviewer } from "./seam";

export { dateWords, whenWords } from "../shared/when/words";
export { warningWords } from "../shared/words";
export { NOTE_MOST, noteTooLongWords, pickWords };
export { viaWords } from "../shared/words";
/** An offer's sides and facts, which Mail's trade offer letter says too (#2970). */
export {
  closesWords,
  goneWords,
  reviewRuleWords,
  reviewWords,
  youGetWords,
  youGiveWords,
} from "../shared/trade/words";

export const TRADES_TITLE = "Trades";
export const tradesLoadingWords = "Loading your trades…";
export const tradeFailedWords = changeFailedWords;

/** Before the draft, with picks to swap, the notice says they can be first (S08.7; the second
 *  playtest, #5031: the refusal alone stopped two managers swapping picks). */
export const picksSwapWords = "You can swap draft picks until the draft starts.";
/** The Trades screen's notice while trades are shut: the refusal's sentence (`shutWords`, the same
 *  the server gives), after the pick swap's
 *  while `picksToSwap`. */
export const shutNoticeWords = (shut: NonNullable<TradesShut>, picksToSwap: boolean) =>
  shut === "beforeDraft" && picksToSwap ? `${picksSwapWords} ${shutWords[shut]}` : shutWords[shut];

// The Offers tab.
export const OFFERS_TITLE = "Offers";
export const offersTableLabel = "Your trade offers";
/** An offer's sides and facts, as the tables' heads and the selected offer's panel say them. */
const withWords = "With";
export const waitingOnWords = "Waiting on";
export const offersColumns = {
  with: { short: withWords, long: withWords },
  get: { short: youGetWords, long: youGetWords },
  give: { short: youGiveWords, long: youGiveWords },
  waiting: { short: waitingOnWords, long: waitingOnWords },
  closes: { short: closesWords, long: "When it closes, or its review ends" },
} as const;
/** The Offers table's groups (Glossary, trade groups); "With the commissioner" also marks a squad's player or pick held in a trade
 *  under review, on the New offer tab. */
export const groupWords = {
  toYou: "Your reply",
  fromYou: "Sent",
  inReview: "With the commissioner",
} as const;
/** The review group's head by who reviews it: "With the league" where a league vote does (Craig, 18 Nov 2026). */
export const inReviewGroupWords = (reviewer: Reviewer | null) => (reviewer === "vote" ? "With the league" : groupWords.inReview);
export const noOffersWords = "No offers open.";
/** A Mail letter's link names an offer that is no longer open (#4465). */
export const offerClosedWords = "That offer has closed.";

/** Who an offer waits on: you, the other team, or whoever reviews it. */
export const youWords = "You";
export const reviewerWords: Record<Reviewer, string> = {
  commissioner: "The commissioner",
  coCommissioner: "The co-commissioner",
  vote: "A league vote",
};

// The Closed offers panel: those that ended this season without going through, newest first.
export const CLOSED_TITLE = "Closed offers";
export { THIS_SEASON as thisSeasonWords } from "../shared/when/words";
export const closedTableLabel = "Your closed trade offers";
export const closedColumns = {
  with: { short: withWords, long: withWords },
  get: { short: youGetWords, long: youGetWords },
  give: { short: youGiveWords, long: youGiveWords },
  closed: { short: "Closed", long: "Why it closed" },
  when: { short: "When", long: "When" },
} as const;
export const noClosedWords = "No closed offers this season.";
export const olderWords = "Older ›";
/** Under a list the read cut short this season (#4352). */
export const olderLeftOutWords = "Older ones aren't shown.";

// The Finished trades panel: every team's that went through this season, newest first (`S08.43`, `S08.56`).
export const FINISHED_TITLE = "Finished trades";
export const finishedTableLabel = "The league's finished trades";
export const finishedColumns = {
  teams: { short: "Teams", long: "Teams" },
  first: { short: "Who got who", long: "Who the first team got" },
  /** Read out only: the head beside it covers both sides. */
  second: { short: "", long: "Who the second team got" },
  when: { short: "When", long: "When" },
} as const;
export const noFinishedWords = "No finished trades this season.";

type ClosedWhy = Pick<ClosedOffer, "why" | "fromTeamId" | "fromTeamName" | "toTeamId" | "toTeamName">;

/** Why an offer closed, as "You rejected it" when the reader's team acted and "Tigers rejected it"
 *  when the other did (`S08.50`): a rejection or a counter is the offered team's answer, a
 *  withdrawal the offering team's. */
export function closedWhyWords(offer: ClosedWhy, myTeamId: Id<"teams">): string {
  const [teamId, teamName] =
    offer.why === "withdrawn" ? [offer.fromTeamId, offer.fromTeamName] : [offer.toTeamId, offer.toTeamName];
  return whyClosedWords(offer.why, teamId === myTeamId ? youWords : teamName);
}

/** Why an offer closed, `who` naming the team that withdrew, rejected or countered it. */
export function whyClosedWords(why: ClosedOffer["why"], who: string): string {
  switch (why) {
    case "withdrawn":
      return `${who} withdrew it`;
    case "rejected":
      return `${who} rejected it`;
    case "countered":
      return `${who} countered it`;
    case "deadline":
      return "Unanswered by the deadline";
    case "tradeDeadline":
      return "Trade deadline passed";
    case "unusedGameweek":
      return "No league games this gameweek, so no trades";
    case "draftStarted":
      return "The draft started";
    case "notDrafting":
      return "The league isn't drafting";
    case "pickTraded":
      return "Its pick was traded";
    case "autoTeam":
      return "A team went into Away mode";
    case "playerLeft":
      return "A player left his squad";
    case "leftPremierLeague":
      return "A player left the Premier League";
    case "blocked":
      return "Stopped in review";
    case "failed":
      return "Couldn't go through";
  }
}

// The selected offer's panel.
export const offerToYouTitle = (teamName: string) => `${teamName}'s offer`;
export const yourOfferToTitle = (teamName: string) =>
  `Your offer to ${teamName}`;
export const tradeWithTitle = (teamName: string) =>
  `Your trade with ${teamName}`;
export { YOUR_SQUAD_TITLE as yourSquadWords } from "../shared/words";
export const theirSquadWords = "Their squad";
export const reviewEndsWords = "Review ends";
export const squadAfterWords = (count: number, maximum: number | null) =>
  maximum === null ? `${count} after the trade` : `${count} of ${maximum} after the trade`;
/** The manager's own squad's warning, saying it is his. */
export const afterItWords = (warning: string) => `Your squad after the trade: ${warning}`;
/** New offer's line for the other side's squad, naming its team. */
export const theirsAfterItWords = (teamName: string, warning: string) =>
  `${teamName} after the trade: ${warning}`;

export const acceptWords = "Accept";
export const counterWords = "Counter-offer";
export const rejectWords = "Reject";
export { withdrawWords } from "../shared/controls/words";
export const rejectQuestion = (teamName: string) =>
  `Reject ${teamName}'s offer?`;
export const rejectYesWords = "Reject it";
export const rejectNoWords = "Keep it";
/** One side of a trade in a sentence: "Saka, Rice and Palmer", a pick, or nobody. */
const sideWords = (names: readonly string[]) =>
  names.length === 0
    ? nobodyWords.toLowerCase()
    : names.length === 1
      ? names[0]!
      : `${names.slice(0, -1).join(", ")} and ${names.at(-1)!}`;
/** Accept's confirm (`S08.42`): who comes in and who goes, each side's names or its pick. */
export const acceptQuestion = (teamName: string, comeIn: readonly string[], go: readonly string[]) =>
  `Accept ${teamName}'s offer? You get ${sideWords(comeIn)}, you give ${sideWords(go)}.`;
export const acceptYesWords = "Accept it";
export const acceptNoWords = "Not yet";

// A trade the manager reviews (Craig, 10 Nov 2026): its Others' trades to check group at the top of
// Offers, and its panel with Vote to stop this trade, Against or Take back (Glossary, trade groups). Only his own vote shows, never the count.
export const toReviewWords = "Others' trades to check";
export const betweenWords = (fromTeamName: string, toTeamName: string) =>
  `${fromTeamName} and ${toTeamName}`;
export const teamGetsWords = (teamName: string) => `${teamName} get`;
/** A side of a finished trade: "Tigers got" beside who they got, "You got" on his own. */
export const teamGotWords = (teamName: string) => `${teamName} got`;
export const tradeBetweenTitle = (fromTeamName: string, toTeamName: string) =>
  `The trade between ${fromTeamName} and ${toTeamName}`;
/** How the trade is reviewed, from the reviewer's side. */
export const yourReviewWords = {
  block: "You can stop it",
  against: leagueVoteWords,
  takeBack: leagueVoteWords,
} as const;
export const blockWords = "Vote to stop this trade";
/** Beside it: why another team's trade is his to stop (Craig, 18 Nov 2026). */
export const leagueChecksWords = "The league checks trades before they go through.";
export const blockQuestion = (fromTeamName: string, toTeamName: string) =>
  `Stop the trade between ${fromTeamName} and ${toTeamName}?`;
export const blockYesWords = "Stop it";
export const blockNoWords = "Let it stand";
export const againstWords = "Against";
export const votedAgainstWords = "You voted against";
export const takeBackWords = "Take back";

// The New offer tab.
export const YOUR_OFFER_TITLE = "Your offer";
export const YOUR_COUNTER_TITLE = "Your counter";
export const squadCountWords = (count: number, maximum: number | null) =>
  maximum === null ? `${count}` : `${count} of ${maximum}`;
export const partnerLabel = "Team to trade with";
export const toTeamWords = (teamName: string) => `To ${teamName}`;
export { noPointsWords, squadTableLabel } from "../shared/words";
export const squadColumns = {
  /** Read out only: the approved picture draws no word over the tick boxes (#3345). */
  tick: { short: "", long: "In the offer" },
  position: { short: "Pos", long: "Position" },
  player: { short: "Player", long: "Player" },
  points: seasonPointsHead,
  form: { short: "Form", long: "Points in the last finished gameweeks, oldest first" },
} as const;
export const formLabel = (playerName: string) => `${playerName}'s points in the last finished gameweeks, oldest first`;
export const tickLabel = (playerName: string) => `Trade ${playerName}`;
/** The Picks block under each squad on the New offer tab (#1096; the approved trades README,
 *  Picks): the draft picks a team holds before the draft, one for one and nothing else (spec/04). */
export const PICKS_TITLE = "Picks";
export const picksTableLabel = (teamName: string) => `${teamName}'s picks`;
export const pickRoundWords = (round: number) => `Round ${round}`;
export const pickTickLabel = (round: number, teamName: string) =>
  `Trade ${pickWords(round, teamName)}`;
/** Nothing ticked yet: the box puts a man in the offer, his name opens his card (#4163). */
export const tickToOfferWords = "Tick a player's box to put him in the offer. His name opens his card.";
/** Before the draft with nothing ticked, or one pick ticked and none on the other side: a pick
 *  trade is one pick each way, the only trade open then (S08.7). */
export const pickEachWords = "Tick a pick on each side.";
/** The picture says "Note, one line"; the Glossary avoids "line" (it means an area of the pitch),
 *  so the label takes spec/08's own "one-line note". */
export const noteLabel = "One-line note";
export const sendOfferWords = "Send offer";
export const sendCounterWords = "Send counter-offer";
export const clearWords = "Clear";
export const noPartnerWords = "No other team can trade now.";
/** Other teams can trade, but none is chosen: the one that was went on the auto team. */
export const pickPartnerWords = "Pick a team to trade with.";
/** A counter's team, which can't be changed, went on the auto team. */
export const partnerCantTradeWords = (teamName: string) => `${teamName} can't trade now.`;
/** The manager's own team is in Away mode, said before he builds an offer (spec/08). */
export const youAreAwayWords = "You're in Away mode, so you can't trade. Switch it off in My team's Settings.";
