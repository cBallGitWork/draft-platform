// The player card's tests' fake seam (shell.harness.tsx hands it to the app): the cards it holds by
// player code, so a test sees what a card shows and what was asked for, an override among it.

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { CardAction, PlayerCard, PlayerCardSeam, PositionRank, Released, RuledGoal, WaiverChanges } from "../../../src/playerCard/seam";
import { fakeScouts, type ScoutsData } from "./scouts.harness";
import { serverStore } from "./serverStore";
import { fakeShortlist, type ShortlistData } from "./shortlist.harness";

/** The id the fake server gives a claim it puts in. */
export const A_CLAIM_ID = "claim-1" as Id<"waiverClaims">;

/** What the fake server holds: each player's card, or nothing yet while it loads. */
export type PlayerCardData = {
  cards?: readonly PlayerCard[];
  loading?: boolean;
  shortlist?: ShortlistData;
  scouts?: ScoutsData;
  /** What the server says to an override, or to its removal: null when it makes it. */
  overrideRefusal?: string | null;
  /** The card's waiver action on each player by code; none for a player not named. */
  actions?: ReadonlyMap<number, CardAction>;
  /** What the server says to a drop, a claim or a pickup: null when it makes it. */
  waiverRefusal?: string | null;
  /** The players released onto waivers by code, each with the run that can first take him. */
  released?: ReadonlyMap<number, Released>;
  /** His rank at each position, by "code position" ("1001 CAM"); loading for one not named. */
  ranks?: ReadonlyMap<string, PositionRank>;
  /** His goals the site ruled the assist of, by the match (spec/24 S24.18). */
  ruledGoals?: ReadonlyMap<number, readonly RuledGoal[]>;
};

const NO_ACTION: CardAction = { kind: "none" };
type Claim = Extract<CardAction, { kind: "claim" }>;

export function fakePlayerCard({ cards = [], loading = false, shortlist, scouts, overrideRefusal = null, actions = new Map(), waiverRefusal = null, released = new Map(), ranks = new Map(), ruledGoals = new Map() }: PlayerCardData = {}) {
  const override = vi.fn<ReturnType<PlayerCardSeam["useOverride"]>>(() => Promise.resolve(overrideRefusal));
  const answer = () => Promise.resolve(waiverRefusal);
  const heldActions = serverStore(actions);
  /** Changes the manager's bids on a player on waivers. */
  const changeBids = (playerCode: number, change: (bids: Claim["bids"], squad: Claim["squad"]) => Claim["bids"]) => {
    const action = heldActions.get().get(playerCode);
    if (action?.kind === "claim") heldActions.set(new Map([...heldActions.get(), [playerCode, { ...action, bids: change(action.bids, action.squad) }]]));
  };
  const waiverChanges = {
    drop: vi.fn<WaiverChanges["drop"]>(answer),
    // As the server does: the card's action then holds the bid, until it is withdrawn.
    claim: vi.fn<WaiverChanges["claim"]>((_leagueId, playerCode, dropCode) => {
      if (waiverRefusal === null) changeBids(playerCode, (bids, squad) => [...bids, { claimId: A_CLAIM_ID, dropName: squad.find((held) => held.playerCode === dropCode)?.playerName ?? null }]);
      return answer();
    }),
    withdraw: vi.fn<WaiverChanges["withdraw"]>((_leagueId, claimId) => {
      if (waiverRefusal === null) for (const playerCode of heldActions.get().keys()) changeBids(playerCode, (bids) => bids.filter((bid) => bid.claimId !== claimId));
      return answer();
    }),
    // As the server does: he is then the manager's own, to drop.
    pickUp: vi.fn<WaiverChanges["pickUp"]>((_leagueId, playerCode) => {
      if (waiverRefusal === null) heldActions.set(new Map([...heldActions.get(), [playerCode, { kind: "drop", goes: "freeAgent" }]]));
      return answer();
    }),
  };
  const removeOverride = vi.fn<ReturnType<PlayerCardSeam["useRemoveOverride"]>>(() => Promise.resolve(overrideRefusal));
  return {
    override,
    useOverride: () => override,
    removeOverride,
    useRemoveOverride: () => removeOverride,
    waiverChanges,
    useWaiverChanges: () => waiverChanges,
    useCardAction: (_leagueId: unknown, playerCode: number): CardAction => heldActions.use((held) => held.get(playerCode) ?? NO_ACTION),
    /** The waiver actions change while a card is open, as when a player is dropped in another tab. */
    showActions: heldActions.set,
    useReleased: (_leagueId: unknown, playerCode: number): Released | null => released.get(playerCode) ?? null,
    usePositionRank: vi.fn<PlayerCardSeam["usePositionRank"]>((_leagueId, playerCode, position) => ranks.get(`${playerCode} ${position}`)),
    useRuledGoals: vi.fn<PlayerCardSeam["useRuledGoals"]>((_leagueId, _playerCode, fixtureCode) => ruledGoals.get(fixtureCode) ?? []),
    ...fakeShortlist(shortlist),
    ...fakeScouts(scouts),
    usePlayerCard: vi.fn<PlayerCardSeam["usePlayerCard"]>((_leagueId, playerCode) =>
      loading ? undefined : (cards.find((card) => card.code === playerCode) ?? null),
    ),
  };
}
