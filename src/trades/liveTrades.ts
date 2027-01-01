import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { clockHourOf } from "../../convex/home/homeAt";
import { seasonStartYear } from "../../convex/shared/time";
import { tradesAt, tradesInHourAt } from "../../convex/trades/tradesAt";
import { answerOf, refusalOf } from "../shared/refusal";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import type { TradeChanges, TradesSeam } from "./seam";
import { tradeFailedWords } from "./words";

/** Trades' seam filled in by Convex. */
export const liveTrades: TradesSeam = {
  // Asked for the hour, never the minute (#2008): whether trades are shut and when each offer closes
  // move on with the clock, so they are worked out here at the screen's minute (tradesAt.ts). The
  // last answer is held across the hour's turn, so a half-made offer survives the clock (#1747);
  // once a deadline past its hour falls, it can't say the minute, so the last minute's stays up.
  useTrades: function useTrades(leagueId) {
    const minute = useMinute();
    const loaded = useQuery(api.trades.tradeScreen.ofMyTeam, { leagueId, hour: clockHourOf(minute) });
    const held = useLastLoaded(loaded, leagueId);
    const shown = useMemo(() => {
      if (loaded !== undefined) return tradesInHourAt(loaded, minute);
      return held === undefined ? undefined : tradesAt(held, minute);
    }, [loaded, held, minute]);
    return useLastLoaded(shown, leagueId);
  },
  useSquadFigures: (leagueId, teamId) => useQuery(api.trades.squadFigures.ofTeam, teamId === null ? "skip" : { leagueId, teamId }),
  useTickWarnings: (leagueId, toTeamId, { gives, gets }) =>
    useQuery(api.trades.tradeSquads.ofTicks, toTeamId === null ? "skip" : { leagueId, toTeamId, gives: [...gives], gets: [...gets] }),
  useReviews: (leagueId) =>
    useQuery(api.trades.reviewScreen.toReview, { leagueId }),
  useFinishedTrades: function useFinishedTrades(leagueId) {
    const season = seasonStartYear(useMinute());
    return useQuery(api.trades.finishedTrades.ofLeague, { leagueId, season });
  },
  useOfferClosed: (leagueId, offerId) =>
    useQuery(api.trades.tradeScreen.offerClosed, offerId === undefined ? "skip" : { leagueId, offerId }),
  useTradeChanges: function useTradeChanges() {
    const offer = useMutation(api.trades.tradeOffers.offer);
    const counter = useMutation(api.trades.tradeOffers.counter);
    const accept = useMutation(api.trades.tradeOffers.accept);
    const reject = useMutation(api.trades.tradeOffers.reject);
    const withdraw = useMutation(api.trades.tradeOffers.withdraw);
    const block = useMutation(api.trades.tradeReview.block);
    const against = useMutation(api.trades.tradeReview.against);
    const takeBack = useMutation(api.trades.tradeReview.takeBack);
    return useMemo<TradeChanges>(
      () => ({
        offer: (leagueId, toTeamId, terms) =>
          answerOf(
            async () => ({ offerId: (await offer({ leagueId, toTeamId, ...terms })).offerId }),
            "Making a trade offer",
            tradeFailedWords,
          ),
        counter: (leagueId, offerId, terms) =>
          answerOf(
            async () => ({ offerId: (await counter({ leagueId, offerId, ...terms })).offerId }),
            "Countering a trade offer",
            tradeFailedWords,
          ),
        accept: (leagueId, offerId) =>
          refusalOf(
            () => accept({ leagueId, offerId }),
            "Accepting a trade offer",
            tradeFailedWords,
          ),
        reject: (leagueId, offerId) =>
          refusalOf(
            () => reject({ leagueId, offerId }),
            "Rejecting a trade offer",
            tradeFailedWords,
          ),
        withdraw: (leagueId, offerId) =>
          refusalOf(
            () => withdraw({ leagueId, offerId }),
            "Withdrawing a trade offer",
            tradeFailedWords,
          ),
        block: (leagueId, offerId) =>
          refusalOf(
            () => block({ leagueId, offerId }),
            "Blocking a trade",
            tradeFailedWords,
          ),
        against: (leagueId, offerId) =>
          refusalOf(
            () => against({ leagueId, offerId }),
            "Voting against a trade",
            tradeFailedWords,
          ),
        takeBack: (leagueId, offerId) =>
          refusalOf(
            () => takeBack({ leagueId, offerId }),
            "Taking back a vote against a trade",
            tradeFailedWords,
          ),
      }),
      [offer, counter, accept, reject, withdraw, block, against, takeBack],
    );
  },
};
