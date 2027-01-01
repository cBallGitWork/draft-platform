import { MOST_IN_SQUAD } from "../leagues/leagueLimits";
import { andListWords, capitalised } from "../shared/moments";
import { draftFirst, type DraftCloses } from "../trades/draftCloses";
import type { OfferClose } from "../trades/tradeShut";
import { shutWords } from "../trades/tradeShutWords";
import type { TellMoment } from "./letterMoments";
import type { Words } from "./letterShape";

// What trades' Mail letters say (spec/08 Trades, spec/16; #383): split from letterWords.ts, as
// waivers' are (waiverLetterWords.ts). ../trades/ files them.

/** A trade as its letters name it: each team by name, and each side's players, or its one pick,
 *  by name. */
export type TradeWords = {
  fromTeamName: string;
  toTeamName: string;
  /** The players, or the pick, going from the offering team to the other. */
  gives: readonly string[];
  /** The players, or the pick, coming from the other team to the offering one. */
  gets: readonly string[];
  note: string | null;
};

/** A draft pick in a trade (#1096), named by the team whose pick in the round it is: "the Lions
 *  round 3 pick", even once another team holds it. */
export const pickWords = (round: number, teamName: string) => `the ${teamName} round ${round} pick`;

const nobody = (players: readonly string[]) => (players.length === 0 ? "nobody" : andListWords(players));

/** "Lions give Saka and Rice; Tigers give Palmer." */
function sides({ fromTeamName, toTeamName, gives, gets }: TradeWords): string {
  return `${fromTeamName} give ${nobody(gives)}; ${toTeamName} give ${nobody(gets)}.`;
}

/** "Rice for Mbeumo": what goes each way, the offering team's side first, so two offers between the
 *  same teams can be told apart in Mail (#3798, #4517); a side giving nobody gives "nothing". */
function swapWords({ gives, gets }: TradeWords): string {
  const of = (players: readonly string[]) => (players.length === 0 ? "nothing" : andListWords(players));
  return `${of(gives)} for ${of(gets)}`;
}

const noteWords = ({ note }: TradeWords) => (note === null ? "" : ` Note: "${note}"`);

/** When an offer closes unanswered, as its letter says it: at the next deadline, or once the trade
 *  deadline's gameweek's last match is over (S08.9, #1492); a pick trade when the draft starts, if
 *  that comes first or no date is set (S04.4, #4451). */
function offerClosesWords(closes: OfferClose, tell: TellMoment): string {
  if (closes !== null && "draftStartsAt" in closes) {
    return closes.draftStartsAt === null ? "when the draft starts" : `when the draft starts on ${tell(closes.draftStartsAt)}`;
  }
  const at = closes === null || closes.at !== null ? "at the next deadline" : `after gameweek ${closes.gameweek}'s last match`;
  return closes?.orDraftStart === true ? `${at} or when the draft starts, whichever comes first` : at;
}

/** To both managers when an offer is made, or a counter that closes the one before it, saying when
 *  it closes unanswered (`closes`, tradeShut.ts's `offerCloses`). `who` made it, his team beside his
 *  name, so it never reads as a trade for another team's men (`S08.58`). */
export function offerLetter(trade: TradeWords, who: string, countered: boolean, closes: OfferClose, tell: TellMoment): Words {
  const by = `${who} (${trade.fromTeamName})`;
  const made = countered
    ? `${by} countered ${trade.toTeamName}'s offer, which closes the old one. ${sides(trade)}`
    : `${by} offered ${trade.toTeamName} a trade. ${sides(trade)}`;
  return {
    subject: `Trade offer: ${swapWords(trade)}`,
    body: `${made}${noteWords(trade)} ${trade.toTeamName} can accept, reject or counter. If nobody answers, it closes ${offerClosesWords(closes, tell)}.`,
  };
}

/** Why an offer closed before it was accepted (spec/08; Craig, 6 Nov 2026, on #383). */
export type OfferClosed =
  | { why: "withdrawn" | "rejected" | "deadline" | "tradeDeadline" | "draftStarted" | "notDrafting" }
  | { why: "pickTraded"; pickName: string }
  | { why: "autoTeam"; teamName: string }
  | { why: "playerLeft"; playerName: string; teamName: string }
  | { why: "leftPremierLeague"; playerName: string };

/** Why a pick offer closed when its league said "We're not drafting", and why a new one is
 *  refused (S04.63). */
export const notDraftingWords = "The league isn't drafting, so there are no picks to trade.";

/** A player named as the one who left, as an offer's closing line and My team's By cell say it
 *  ("Kudus left the Premier League.", S12.75). */
export const playerLeftLeagueWords = (playerName: string) => `${playerName} left the Premier League.`;

/** To both managers when an offer closes unaccepted, its headline saying so first, then naming its
 *  players ("Offer closed: Rice for Mbeumo"); its text says whose it was and why. */
export function offerClosedLetter(trade: TradeWords, closed: OfferClosed): Words {
  const because = (() => {
    switch (closed.why) {
      case "withdrawn":
        return `${trade.fromTeamName} withdrew it.`;
      case "rejected":
        return `${trade.toTeamName} rejected it.`;
      case "deadline":
        return "Nobody answered it by the deadline.";
      case "tradeDeadline":
        return shutWords.tradeDeadline;
      case "autoTeam":
        return `${closed.teamName} is now in Away mode, which doesn't trade.`;
      case "playerLeft":
        return `${closed.playerName} left ${closed.teamName}'s squad.`;
      case "leftPremierLeague":
        return playerLeftLeagueWords(closed.playerName);
      case "draftStarted":
        return "The draft started, and picks can't be traded once it has.";
      case "notDrafting":
        return notDraftingWords;
      case "pickTraded":
        return `Another trade took ${closed.pickName}.`;
    }
  })();
  return { subject: `Offer closed: ${swapWords(trade)}`, body: `${because} The offer was: ${sides(trade)}` };
}

/** To both managers when the draft starts and undoes their pick trade (#1457): `pickName`, one of
 *  its picks, is in a round past the draft's `rounds`, or went back when an earlier trade was undone. */
export function pickTradeUndoneLetter(trade: TradeWords, pickName: string, undone: { why: "roundCut" | "pickBack" }, rounds: number): Words {
  const because =
    undone.why === "roundCut"
      ? `The draft has ${rounds} rounds, so ${pickName} isn't in it.`
      : `An earlier trade was undone, so ${pickName} went back to the team that held it before.`;
  return {
    subject: `The trade between ${trade.fromTeamName} and ${trade.toTeamName} is undone`,
    body: `${because} Both picks go back to the teams that held them before the trade. The trade was: ${sides(trade)}`,
  };
}

/** Who reviews an accepted trade, as its letters name them. */
export type ReviewWords = { kind: "veto"; by: string } | { kind: "vote" };

/** What a pick trade's review letters add when the draft's start, which closes it unmade (S04.4),
 *  may come before its review ends at `endsAt` (#4451); nothing for a players' trade. */
function draftStartWords(draft: DraftCloses, endsAt: number, tell: TellMoment): string {
  const first = draftFirst(draft, endsAt);
  if (first === null) return "";
  if (first === "unset") return " If the draft starts first, that closes the trade without the picks moving.";
  return ` But the draft starts first, on ${tell(first)}. That closes the trade without the picks moving.`;
}

/** To both managers when an offer is accepted and goes into review, until `endsAt`; `draft` a pick
 *  trade's, whose start closes it (S04.4). */
export function acceptedLetter(trade: TradeWords, review: ReviewWords, endsAt: number, draft: DraftCloses, tell: TellMoment): Words {
  const until = tell(endsAt);
  const who =
    review.kind === "veto"
      ? `${review.by} can stop it until ${until}.`
      : `The other managers can vote against it until ${until}. It's stopped only if most of them do.`;
  const moved = draft === null ? "the players move" : "the picks move";
  return {
    subject: `${trade.toTeamName} accepted ${trade.fromTeamName}'s trade`,
    body: `${sides(trade)} It's in review. ${who} If nobody stops it, ${moved} then.${draftStartWords(draft, endsAt, tell)}`,
  };
}

/** To whoever reviews an accepted trade: the one who may block it, or each manager who may vote
 *  against it (spec/08: "with Block in it", "with Against in it"; the button is now "Vote to stop
 *  this trade", Glossary, trade groups). */
export function reviewLetter(trade: TradeWords, review: ReviewWords, endsAt: number, draft: DraftCloses, tell: TellMoment): Words {
  const until = tell(endsAt);
  const draftStart = draftStartWords(draft, endsAt, tell);
  return review.kind === "veto"
    ? {
        subject: `Stop the trade between ${trade.fromTeamName} and ${trade.toTeamName}?`,
        body: `${trade.toTeamName} accepted ${trade.fromTeamName}'s trade. ${sides(trade)} Press Vote to stop this trade by ${until}, or it goes through.${draftStart}`,
      }
    : {
        subject: `Vote on the trade between ${trade.fromTeamName} and ${trade.toTeamName}`,
        body: `${trade.toTeamName} accepted ${trade.fromTeamName}'s trade. ${sides(trade)} Vote Against by ${until} if you think it shouldn't go through. It's stopped only if most of the managers still playing vote against it.${draftStart}`,
      };
}

/** To the whole league when a trade goes through: the usual trade letter (spec/16), naming each
 *  team whose squad it pushes past the league's limits (spec/08: warned, as an assignment is). */
export function tradeMadeLetter(trade: TradeWords, overLimits: readonly string[]): Words {
  const warned = overLimits.length === 0 ? "" : ` ${andListWords(overLimits)} ${overLimits.length === 1 ? "is" : "are"} now outside the league's squad limits.`;
  return {
    subject: `${trade.fromTeamName} and ${trade.toTeamName} traded`,
    body: `${capitalised(nobody(trade.gives))} to ${trade.toTeamName}; ${nobody(trade.gets)} to ${trade.fromTeamName}.${warned}`,
  };
}

/** To the whole league when a trade is blocked in review. */
export function tradeBlockedLetter(trade: TradeWords, review: ReviewWords): Words {
  const by = review.kind === "veto" ? `${review.by} stopped it` : "Most of the managers voted against it";
  return {
    subject: `The trade between ${trade.fromTeamName} and ${trade.toTeamName} was stopped`,
    body: `${by}, so nobody moves. The trade was: ${sides(trade)}`,
  };
}

/** Why a trade that cleared review can't be made (#1325): a player in it is no longer on his side's
 *  team, moved by the commissioner while it was in review; a team would hold more than the most in
 *  a squad, filled meanwhile by another trade or an assignment; or anything else that stops it. */
export type TradeFailed =
  | { why: "playerGone"; playerName: string; teamName: string }
  | { why: "squadFull"; teamName: string }
  | { why: "error" };

/** To both managers when a trade cleared review but can't be made, saying why. */
export function tradeFailedLetter(trade: TradeWords, failed: TradeFailed): Words {
  const because = (() => {
    switch (failed.why) {
      case "playerGone":
        return `${failed.playerName} is no longer in ${failed.teamName}'s squad`;
      case "squadFull":
        return `${failed.teamName} would hold more than ${MOST_IN_SQUAD} players`;
      case "error":
        return "It couldn't be made";
    }
  })();
  return {
    subject: `The trade between ${trade.fromTeamName} and ${trade.toTeamName} didn't go through`,
    body: `${because}, so nobody moves. The trade was: ${sides(trade)}`,
  };
}
