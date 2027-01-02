// Trades' tests' fake seam (shell.harness.tsx hands it to the app): the manager's Team 1, Team 2
// to trade with, nothing offered or closed unless a test says.

import { act } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { HeldTrades } from "../../../convex/trades/tradeScreen";
import type { TeamWarnings } from "../../../convex/trades/tradeSquads";
import type {
  PlayerFigures,
  ClosedOffer,
  FinishedTrade,
  FinishedTrades,
  ScreenOffer,
  ScreenTeam,
  TradedPlayer,
  TradeChanges,
  TradesSeam,
  TradesView,
  TradeToReview,
} from "../../../src/trades/seam";
import { ARSENAL, CHELSEA } from "../convex/footballRows.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "./teams.harness";

export { ARSENAL, CHELSEA } from "../convex/footballRows.harness";

/** The flag of a man who can play. */
export const NO_FLAG: TradedPlayer["flag"] = { availability: "available", availabilityReason: null, sidelineKind: null };

export const SAKA: TradedPlayer = {
  playerId: 1001,
  name: "Saka",
  position: "W",
  club: ARSENAL,
  gone: false,
  flag: NO_FLAG,
};
export const RICE: TradedPlayer = {
  playerId: 1002,
  name: "Rice",
  position: "CDM",
  club: ARSENAL,
  gone: false,
  flag: NO_FLAG,
};
export const PALMER: TradedPlayer = {
  playerId: 1003,
  name: "Palmer",
  position: "CAM",
  club: CHELSEA,
  gone: false,
  flag: NO_FLAG,
};
export const JAMES: TradedPlayer = {
  playerId: 1004,
  name: "James",
  position: "FB",
  club: CHELSEA,
  gone: false,
  flag: NO_FLAG,
};

export const MY_TEAM = "team-1" as Id<"teams">;
export const THEIR_TEAM = "team-2" as Id<"teams">;
export const DEADLINE = Date.parse("2026-11-14T11:00:00Z");

export const screenTeam = (
  teamId: Id<"teams">,
  teamName: string,
  players: readonly TradedPlayer[],
  rest: Partial<ScreenTeam> = {},
): ScreenTeam => ({
  teamId,
  teamName,
  onAutoTeam: false,
  players: players.map((player) => ({ ...player, held: null })),
  picks: [],
  ...rest,
});

/** The id the fake server gives an offer or counter it makes. */
export const SENT_OFFER = "sent-1" as Id<"tradeOffers">;

/** An offer from Team 2 to Team 1, Palmer for Saka, open until gameweek 10's deadline, unless `rest` says. */
export const screenOffer = (rest: Partial<ScreenOffer> = {}): ScreenOffer => ({
  offerId: "offer-1" as Id<"tradeOffers">,
  fromTeamId: THEIR_TEAM,
  fromTeamName: THEIR_TEAM_NAME,
  toTeamId: MY_TEAM,
  toTeamName: MY_TEAM_NAME,
  gives: [PALMER],
  gets: [SAKA],
  picks: null,
  pickTerms: null,
  note: null,
  madeAt: Date.parse("2026-11-08T16:40:00Z"),
  closes: { gameweek: 10, at: DEADLINE },
  reviewer: "commissioner",
  reviewEndsAt: null,
  draft: null,
  warnings: [],
  ...rest,
});

/** Team 1 holding Saka and Rice, Team 2 Palmer and James, a commissioner veto, nothing offered. */
export const quietTrades: TradesView = {
  myTeamId: MY_TEAM,
  shut: null,
  squadMaximum: 20,
  teams: [
    screenTeam(MY_TEAM, MY_TEAM_NAME, [SAKA, RICE]),
    screenTeam(THEIR_TEAM, THEIR_TEAM_NAME, [PALMER, JAMES]),
  ],
  offers: [],
  closed: [],
  closedMore: false,
};

/** `view` as the server's hour read sends it (convex/trades/tradesAt.ts), before any gameweek has
 *  begun, so it shows the same at every minute. */
export function heldTrades({ shut, offers, ...view }: TradesView): HeldTrades {
  return {
    ...view,
    offers: offers.map(({ closes: _closes, reviewer: _reviewer, ...offer }) => offer),
    gameweeks: [],
    phases: [{ begun: null, shut, offers: offers.map(({ closes, reviewer }) => ({ closes, reviewer })) }],
  };
}

/** Team 2's offer to Team 1, Palmer for Saka, which Team 1 rejected, unless `rest` says. */
export const closedOffer = (rest: Partial<ClosedOffer> = {}): ClosedOffer => ({
  closedId: "closed-1" as Id<"closedTradeOffers">,
  fromTeamId: THEIR_TEAM,
  fromTeamName: THEIR_TEAM_NAME,
  toTeamId: MY_TEAM,
  toTeamName: MY_TEAM_NAME,
  gives: [PALMER],
  gets: [SAKA],
  picks: null,
  closedAt: Date.parse("2026-11-01T12:00:00Z"),
  why: "rejected",
  ...rest,
});

/** Team 2's trade with Team 1 that went through, Palmer for Saka, unless `rest` says. */
export const finishedTrade = (rest: Partial<FinishedTrade> = {}): FinishedTrade => ({
  eventId: "event-1" as Id<"leagueEvents">,
  fromTeamId: THEIR_TEAM,
  fromTeamName: THEIR_TEAM_NAME,
  toTeamId: MY_TEAM,
  toTeamName: MY_TEAM_NAME,
  gives: [PALMER],
  gets: [SAKA],
  picks: null,
  at: Date.parse("2026-11-02T12:00:00Z"),
  ...rest,
});

/** A trade between Team 3 and Team 4 in review, Rice for James, for the manager to block, unless
 *  `rest` says. */
export const tradeToReview = (rest: Partial<TradeToReview> = {}): TradeToReview => ({
  offerId: "review-1" as Id<"tradeOffers">,
  fromTeamId: "team-3" as Id<"teams">,
  toTeamId: "team-4" as Id<"teams">,
  fromTeamName: "Team 3",
  toTeamName: "Team 4",
  gives: [RICE],
  gets: [JAMES],
  picks: null,
  note: null,
  reviewEndsAt: Date.parse("2026-11-11T09:40:00Z"),
  draft: null,
  yours: "block",
  ...rest,
});

/** What the fake server holds: the Trades view and the trades the caller reviews, or nothing yet
 *  while they load; and the refusal each change answers with (null: made). */
export type TradesData = {
  view?: TradesView;
  reviews?: TradeToReview[];
  /** Every team's trades that went through this season, and whether older ones were left out. */
  finished?: FinishedTrades;
  /** What the men on both squads have scored; undefined while it loads. */
  figures?: PlayerFigures[];
  /** The squad limits each side would break with these ticks; none unless a test says. */
  tickWarnings?: (toTeamId: Id<"teams">, ticks: { gives: readonly number[]; gets: readonly number[] }) => TeamWarnings;
  loading?: boolean;
  refusal?: string | null;
  /** Offers the server still holds that the caller's lists leave out: a trade in review he can't
   *  act on, or another league's (#4634). Any other offer in no league's view has closed. */
  held?: Id<"tradeOffers">[];
  /** Another league's view, for a manager in two (#4634); `view` is every other league's. */
  views?: Partial<Record<Id<"leagues">, TradesView>>;
};

export function fakeTrades({
  view = quietTrades,
  reviews = [],
  finished = { rows: [], more: false },
  figures,
  tickWarnings = () => [],
  loading = false,
  refusal = null,
  held = [],
  views = {},
}: TradesData = {}) {
  const changes = {
    offer: vi.fn<TradeChanges["offer"]>(async () => refusal ?? { offerId: SENT_OFFER }),
    counter: vi.fn<TradeChanges["counter"]>(async () => refusal ?? { offerId: SENT_OFFER }),
    accept: vi.fn<TradeChanges["accept"]>(async () => refusal),
    reject: vi.fn<TradeChanges["reject"]>(async () => refusal),
    withdraw: vi.fn<TradeChanges["withdraw"]>(async () => refusal),
    block: vi.fn<TradeChanges["block"]>(async () => refusal),
    against: vi.fn<TradeChanges["against"]>(async () => refusal),
    takeBack: vi.fn<TradeChanges["takeBack"]>(async () => refusal),
  };
  let shown = view;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    ...changes,
    useTrades: vi.fn<TradesSeam["useTrades"]>((leagueId) => {
      const now = useSyncExternalStore(subscribe, () => shown);
      return loading ? undefined : (views[leagueId] ?? now);
    }),
    /** The server's answer changes while Trades is open: another offer closes, a player moves. */
    showView(next: TradesView) {
      shown = next;
      act(() => listeners.forEach((listener) => listener()));
    },
    useSquadFigures: vi.fn<TradesSeam["useSquadFigures"]>(() => (loading ? undefined : figures)),
    useTickWarnings: vi.fn<TradesSeam["useTickWarnings"]>((_, toTeamId, ticks) =>
      loading || toTeamId === null ? undefined : tickWarnings(toTeamId, ticks),
    ),
    useReviews: vi.fn<TradesSeam["useReviews"]>(() =>
      loading ? undefined : reviews,
    ),
    useFinishedTrades: vi.fn<TradesSeam["useFinishedTrades"]>(() => (loading ? undefined : finished)),
    useOfferClosed: vi.fn<TradesSeam["useOfferClosed"]>((_, offerId) => {
      if (loading || offerId === undefined) return undefined;
      const offers = [shown, ...Object.values(views)].flatMap((each) => each?.offers ?? []);
      const open = [...offers, ...reviews].some((offer) => offer.offerId === offerId);
      return !open && !held.includes(offerId);
    }),
    useTradeChanges: vi.fn<TradesSeam["useTradeChanges"]>(() => changes),
  };
}
