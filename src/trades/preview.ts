// Trades in the preview (src/app/preview.ts), as the approved pictures have them
// (docs/design/approved/trades): an offer to you, one from you, one in review under a commissioner
// veto, closed offers below, and the squads to make one from, a player held in the trade under
// review; and a trade between two other teams for the manager to review, which the pictures don't
// draw (Craig's words, 10 Nov 2026, on #383). The teams and their men are the Pro League's, as
// Scouting's preview holds them (#2450). An open offer closes at My team's next deadline, and the
// buttons change the offers for the visit, as Mail's offer letter reads them (#4241). Made up.

import { useSyncExternalStore } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { DAY_MS, HOUR_MS } from "../../convex/shared/time";
import type { ListedPlayer } from "../../convex/scouting/playersList";
import { PREVIEW_GAMEWEEK, previewFlagOf } from "../myTeam/tactics/preview";
import { previewSeasonOf } from "../playerCard/preview";
import { previewPlayers, previewRivals } from "../scouting/preview";
import { previewDone, previewSaves, proLeague } from "../shared/preview";
import { previewIdOf, previewSeason } from "../shared/previewDraw";
import type {
  ClosedOffer,
  FinishedTrade,
  FinishedTrades,
  ScreenOffer,
  ScreenTeam,
  TradeChanges,
  TradedPlayer,
  TradesSeam,
  TradesView,
  TradeToReview,
} from "./seam";

/** A Pro League player as Trades names him: Scouting's (../scouting/preview.ts), at his first
 *  position, so each team holds the men it holds on every other screen (#2450). Trades has always
 *  named Man City in full. */
const traded = ({ playerId, name, positions, club }: ListedPlayer): TradedPlayer => {
  const { availability, availabilityReason, sidelineKind } = previewFlagOf(playerId);
  return {
    playerId,
    name,
    position: positions[0],
    gone: false,
    flag: { availability, availabilityReason, sidelineKind },
    club: club.shortName === "MCI" ? { ...club, name: "Manchester City" } : club,
  };
};
const squadOf = (teamName: string) => previewPlayers.filter(({ ownerTeamName }) => ownerTeamName === teamName).map(traded);
/** A man of `players`, the same object the team's list holds, so a held one shows as held. */
const named = (players: readonly TradedPlayer[], name: string) => players.find((each) => each.name === name)!;

const ME = proLeague.teamName!;
const [RIVAL, THIRD, FOURTH] = previewRivals;
const [mine, rivals, thirds, fourths] = [ME, RIVAL, THIRD, FOURTH].map(squadOf);
const PALMER = named(mine, "Palmer");
const MUNOZ = named(mine, "Muñoz");
const ROGERS = named(mine, "Rogers");
const MURILLO = named(mine, "Murillo");
const GYOKERES = named(rivals, "Gyökeres");
const KERKEZ = named(rivals, "Kerkez");
const DOKU = named(thirds, "Doku");
const TONALI = named(thirds, "Tonali");
const MITOMA = named(thirds, "Mitoma");
const WELBECK = named(fourths, "Welbeck");

const team = (
  teamName: string,
  players: readonly TradedPlayer[],
  held: readonly TradedPlayer[] = [],
): ScreenTeam => ({
  teamId: previewIdOf(teamName),
  teamName,
  onAutoTeam: false,
  players: players.map((each) => ({ ...each, held: held.includes(each) ? "commissioner" : null })),
  // The pictures are mid-season, after the draft, so no picks are left to trade.
  picks: [],
});

const now = Date.now();
/** When an open offer closes unanswered: the next deadline (spec/08), the one My team sets for. */
const CLOSES = { gameweek: PREVIEW_GAMEWEEK, at: previewSeason.deadlineOf(PREVIEW_GAMEWEEK) };
const offer = (
  offerId: string,
  from: string,
  to: string,
  gives: TradedPlayer[],
  gets: TradedPlayer[],
  rest: Partial<ScreenOffer> = {},
): ScreenOffer => ({
  offerId: offerId as Id<"tradeOffers">,
  fromTeamId: previewIdOf(from),
  fromTeamName: from,
  toTeamId: previewIdOf(to),
  toTeamName: to,
  gives,
  gets,
  picks: null,
  pickTerms: null,
  note: null,
  madeAt: now - DAY_MS,
  closes: CLOSES,
  reviewer: "commissioner",
  reviewEndsAt: null,
  draft: null,
  warnings: [],
  ...rest,
});

const closedOffer = (
  closedId: string,
  { fromTeamId, fromTeamName, toTeamId, toTeamName, gives, gets }: Pick<ScreenOffer, "fromTeamId" | "fromTeamName" | "toTeamId" | "toTeamName" | "gives" | "gets">,
  why: ClosedOffer["why"],
  closedAt: number,
): ClosedOffer => ({
  closedId: closedId as Id<"closedTradeOffers">,
  fromTeamId,
  fromTeamName,
  toTeamId,
  toTeamName,
  gives,
  gets,
  picks: null,
  closedAt,
  why,
});
const closedBefore = (closedId: string, from: string, to: string, gives: TradedPlayer[], gets: TradedPlayer[], why: ClosedOffer["why"], daysAgo: number) =>
  closedOffer(closedId, offer(closedId, from, to, gives, gets), why, now - daysAgo * DAY_MS);

const finishedTrade = (eventId: string, from: string, to: string, gives: TradedPlayer[], gets: TradedPlayer[], daysAgo: number): FinishedTrade => ({
  eventId: eventId as Id<"leagueEvents">,
  fromTeamId: previewIdOf(from),
  fromTeamName: from,
  toTeamId: previewIdOf(to),
  toTeamName: to,
  gives,
  gets,
  picks: null,
  at: now - daysAgo * DAY_MS,
});
/** The league's trades done this season: one between two other teams, each holding the man it got,
 *  and the manager's own before it, Murillo in from the fourth team and one of theirs out. */
const finishedTrades: FinishedTrades = {
  rows: [
    finishedTrade("preview-finished-2", RIVAL, THIRD, [TONALI], [KERKEZ], 3),
    finishedTrade("preview-finished-1", ME, FOURTH, [fourths.find((player) => player !== WELBECK)!], [MURILLO], 9),
  ],
  more: false,
};

// A new object only when it changes, as useSyncExternalStore needs.
let view: TradesView = {
  myTeamId: previewIdOf(ME),
  shut: null,
  squadMaximum: 20,
  teams: [team(ME, mine, [MURILLO]), team(RIVAL, rivals), team(THIRD, thirds), team(FOURTH, fourths)],
  offers: [
    offer("preview-offer-1", RIVAL, ME, [GYOKERES], [PALMER, MUNOZ], {
      madeAt: now - HOUR_MS,
      note: "Gyökeres for your two. Palmer's flying, I need a 10.",
    }),
    offer("preview-offer-2", ME, THIRD, [ROGERS], [DOKU], {
      note: "Rogers is a better fit for your 4-3-3.",
    }),
    offer("preview-offer-3", FOURTH, ME, [WELBECK], [MURILLO], {
      closes: null,
      reviewEndsAt: now + 20 * HOUR_MS,
    }),
  ],
  // None the same deal as one still open or in review (#4241).
  closed: [
    closedBefore("preview-closed-1", ME, THIRD, [ROGERS], [MITOMA], "rejected", 2),
    closedBefore("preview-closed-2", FOURTH, ME, [WELBECK], [PALMER], "rejected", 4),
    closedBefore("preview-closed-3", ME, RIVAL, [ROGERS], [GYOKERES], "withdrawn", 5),
  ],
  closedMore: false,
};

/** A trade between two other teams, in review under a commissioner veto: the manager's to block.
 *  Never a man the rival offers the manager too (#4241). */
const toReview: TradeToReview[] = [
  {
    offerId: "preview-review-1" as Id<"tradeOffers">,
    fromTeamId: previewIdOf(THIRD),
    toTeamId: previewIdOf(RIVAL),
    fromTeamName: THIRD,
    toTeamName: RIVAL,
    gives: [TONALI],
    gets: [KERKEZ],
    picks: null,
    note: "Need a left-back.",
    reviewEndsAt: now + 15 * HOUR_MS,
    draft: null,
    yours: "block",
  },
];

/** The offer to the manager, as Mail's trade offer letter lays it out too (mail/preview.ts). */
export const previewOfferToYou = view.offers[0]!;

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const changed = (next: Partial<TradesView>) => {
  view = { ...view, ...next };
  for (const listener of listeners) listener();
  return null;
};
/** Whether the offer to the manager still waits on him, open and unanswered: Mail's Needs you counts
 *  its letter till then (S16.3, as convex/mail/needsYou.ts). */
export const usePreviewOfferToYouWaits = () =>
  useSyncExternalStore(subscribe, () => view.offers.some(({ offerId, reviewEndsAt }) => offerId === previewOfferToYou.offerId && reviewEndsAt === null));

/** The men `codes` names from `teamName`'s squad. */
const menOf = (teamName: string, codes: readonly number[]) => {
  const { players } = view.teams.find((each) => each.teamName === teamName)!;
  return codes.map((code) => players.find((each) => each.playerId === code)!).map(({ held: _, ...man }) => man);
};
/** A new offer from the manager to `toTeamName`, open till the next deadline, under Sent. */
const sent = (toTeamName: string, { gives, gets, note }: Parameters<TradeChanges["offer"]>[2]) =>
  offer(`preview-sent-${Date.now()}`, ME, toTeamName, menOf(ME, gives), menOf(toTeamName, gets), { madeAt: Date.now(), note });
/** The offers with `offerId` off the open ones and onto Closed offers, closed now as `why`. */
const closing = (offerId: Id<"tradeOffers">, why: ClosedOffer["why"]) => {
  const shut = view.offers.find((each) => each.offerId === offerId)!;
  return { offers: view.offers.filter((each) => each !== shut), closed: [closedOffer(`closed-${offerId}`, shut, why, Date.now()), ...view.closed] };
};
const teamNameOf = (teamId: Id<"teams">) => view.teams.find((each) => each.teamId === teamId)!.teamName;

/** The changes, kept for the visit as the server would make them (spec/08 Trades). */
const changes: TradeChanges = {
  offer: previewSaves(async (_leagueId, toTeamId, terms) => {
    const made = sent(teamNameOf(toTeamId), terms);
    changed({ offers: [...view.offers, made] });
    return { offerId: made.offerId };
  }),
  counter: previewSaves(async (_leagueId, offerId, terms) => {
    const { fromTeamName } = view.offers.find((each) => each.offerId === offerId)!;
    const answered = closing(offerId, "countered");
    const made = sent(fromTeamName, terms);
    changed({ ...answered, offers: [...answered.offers, made] });
    return { offerId: made.offerId };
  }),
  // Accepted, it goes to the commissioner, who has 24 hours to block it (spec/08).
  accept: previewSaves(async (_leagueId, offerId) =>
    changed({ offers: view.offers.map((each) => (each.offerId === offerId ? { ...each, closes: null, reviewEndsAt: Date.now() + DAY_MS } : each)) }),
  ),
  reject: previewSaves(async (_leagueId, offerId) => changed(closing(offerId, "rejected"))),
  withdraw: previewSaves(async (_leagueId, offerId) => changed(closing(offerId, "withdrawn"))),
  block: previewDone,
  against: previewDone,
  takeBack: previewDone,
};

export const previewTrades: TradesSeam = {
  useTrades: () => useSyncExternalStore(subscribe, () => view),
  useSquadFigures: (_, teamId) => view.teams.find((each) => each.teamId === teamId)?.players.map(({ playerId }) => {
    const { seasonPoints, form } = previewSeasonOf(playerId);
    return { playerId, seasonPoints, form };
  }),
  useTickWarnings: (_, toTeamId, ticks) => (toTeamId === null ? undefined : previewTickWarnings(toTeamId, ticks)),
  useReviews: () => toReview,
  useFinishedTrades: () => finishedTrades,
  // The preview holds only the offers it shows, so any other it is asked about has closed.
  useOfferClosed: (_, offerId) => (offerId === undefined ? undefined : true),
  useTradeChanges: () => changes,
};

/** The preview's warnings for the ticks: only a squad pushed past the squad maximum, which the
 *  server would warn of with the rest (tradeSquads.ts). */
function previewTickWarnings(toTeamId: Id<"teams">, { gives, gets }: { gives: readonly number[]; gets: readonly number[] }) {
  const side = (teamId: Id<"teams">, out: readonly number[], into: readonly number[]) => {
    const team = view.teams.find((each) => each.teamId === teamId);
    const players = (team?.players.length ?? 0) - out.length + into.length;
    const maximum = view.squadMaximum;
    const over = maximum !== null && players > maximum && players > (team?.players.length ?? 0);
    return { teamId, teamName: team?.teamName ?? "", warnings: over ? [{ kind: "overMaximum" as const, players, maximum }] : [] };
  };
  return [side(view.myTeamId, gives, gets), side(toTeamId, gets, gives)];
}
