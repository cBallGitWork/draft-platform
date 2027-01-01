// The seam for Trades (#383): what its two tabs read and do. Convex fills it in live
// (liveTrades.ts); the preview and the tests hand the screens their own.

import type { Id } from "../../convex/_generated/dataModel";
import type {
  ClosedOffer,
  Reviewer,
  ScreenOffer,
  ScreenTeam,
  TradedPlayer,
  TradesView,
} from "../../convex/trades/tradeScreen";
import type { FinishedTrade, FinishedTrades } from "../../convex/trades/finishedTrades";
import type { PlayerFigures } from "../../convex/trades/squadFigures";
import type { TradeToReview } from "../../convex/trades/reviewScreen";
import type { TeamWarnings } from "../../convex/trades/tradeSquads";
import type { Change } from "../shared/refusal";

export type { ClosedOffer, FinishedTrade, FinishedTrades, PlayerFigures, Reviewer, ScreenOffer, ScreenTeam, TradedPlayer, TradesView, TradeToReview };

/** A draft pick in an offer (#1096): `teamId`'s pick in `round`, whoever holds it now. */
export type TradePick = { round: number; teamId: Id<"teams"> };

/** An offer's players, by code, from the manager's side: what he gives and what he gets, and its
 *  one-line note. A pick trade's `picks` are one each way, its `gives` and `gets` then empty. */
type OfferTerms = {
  gives: number[];
  gets: number[];
  picks?: { gives: TradePick; gets: TradePick };
  note: string | null;
};

/** An offer sent: the new offer's id once made (an object, as `useChange` reads words as a
 *  refusal), or the words saying why not (#4515). It never rejects. */
type Sent =Promise<{ offerId: Id<"tradeOffers"> } | string>;

export type TradeChanges = {
  /** Offers the team a trade. */
  offer(
    leagueId: Id<"leagues">,
    toTeamId: Id<"teams">,
    terms: OfferTerms,
  ): Sent;
  /** Counters the offer to him with these terms, which closes it. */
  counter(
    leagueId: Id<"leagues">,
    offerId: Id<"tradeOffers">,
    terms: OfferTerms,
  ): Sent;
  accept(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
  reject(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
  withdraw(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
  /** Under a veto, blocks the trade in review. */
  block(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
  /** Under a vote, votes against the trade in review, or takes that vote back. */
  against(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
  takeBack(leagueId: Id<"leagues">, offerId: Id<"tradeOffers">): Change;
};

export type TradesSeam = {
  /** The manager's offers and every team's squad, live (a hook): undefined while they load. */
  useTrades(leagueId: Id<"leagues">): TradesView | undefined;
  /** What a team's players have scored, live (a hook): undefined while they load, or for no team. */
  useSquadFigures(leagueId: Id<"leagues">, teamId: Id<"teams"> | null): readonly PlayerFigures[] | undefined;
  /** The squad limits each side would break if the ticked players were offered to the team, his
   *  side first, live (a hook): undefined while they load, or for no team. */
  useTickWarnings(
    leagueId: Id<"leagues">,
    toTeamId: Id<"teams"> | null,
    ticks: { gives: readonly number[]; gets: readonly number[] },
  ): TeamWarnings | undefined;
  /** The trades in review the caller reviews, live (a hook): undefined while they load. A
   *  commissioner with no team asks it too. */
  useReviews(leagueId: Id<"leagues">): TradeToReview[] | undefined;
  /** Every team's trades that went through this season, live (a hook): undefined while they load. A
   *  commissioner with no team asks it too. */
  useFinishedTrades(leagueId: Id<"leagues">): FinishedTrades | undefined;
  /** Whether the offer the address names has closed, as the server holds it (a hook): undefined
   *  while it loads, or when no offer is asked about (#4634). */
  useOfferClosed(leagueId: Id<"leagues">, offerId: Id<"tradeOffers"> | undefined): boolean | undefined;
  /** The changes a manager makes to his trades (a hook). */
  useTradeChanges(): TradeChanges;
};
