import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { draftIsOver, undraftedDueIn } from "../draft/draftRow";
import { lineupAfterDrop } from "../shared/signedIn";
import { managerOf, memberOf, playerOrRefuse, refuse, refusals, teamIn } from "../shared/leagueAccess";
import { squadIsFull } from "../leagues/leagueLimits";
import type { WaiverOrderType } from "../rules/leagueRulesShape";
import { squadRulesNow } from "../shared/squadRulesNow";
import { squadMaximumOf } from "../rules/squadMaximums";
import { hasLeft, playerByCode } from "../football/clubs/players";
import { namedPlayer } from "../schema";
import { heldOrNot, placeOf, squadOf } from "../squads/squadPlace";
import { heldInReview } from "../trades/tradeClose";
import { claimedName, claimsOf } from "./claimRows";
import { unownedOnWaivers, waiverRowOf } from "../shared/onWaivers";
import type { RunAhead } from "../shared/runsAhead";
import { waiversOpenFor } from "./waiverLock";
import { dropLockedWords, notDraftedWords } from "./waiverLockWords";
import { waiverOrderRow } from "./orderSwitch";
import { dropAndTell } from "./waiverPlayers";

// A manager's drop, and a player's waiver state (#1197, spec/08 Waivers and free agency). A drop
// is a release by the manager: the player leaves the squad, the league is told in Mail, as is each
// manager whose shortlist holds him (../scouting/shortlist.ts), and the
// team's first lineup is picked again, as the commissioner's release does (../squads/squads.ts);
// in a saved lineup a starter dropped hands his slot to the first sub (spec/05 `S05.79`).
// He goes on waivers for at least 24 hours, unless the churn rule sends him straight back to the
// free agents: picked up as one and dropped before a deadline has passed. Dropping is never
// restricted but in the lock (waiverLock.ts) and until the draft is over (#1326): before it,
// and while only its picks change squads.

export const dropRefusals = {
  notDrafted: notDraftedWords,
  locked: dropLockedWords,
  notYours: (name: string) => `${name} isn't in your squad.`,
  /** spec/08 (Craig, 6 Nov 2026, on #383): a player in a trade under review is held. */
  held: (name: string) => `${name} is in a trade under review, so he can't be dropped until it finishes.`,
};

/** The manager drops a player from his own squad, onto waivers or, under the churn rule, back to
 *  the free agents. */
export const drop = mutation({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCode }) => {
    const { email, league, team } = await managerOf(ctx, leagueId);
    const { deadlines, now } = await waiversOpenFor(ctx, leagueId, dropRefusals);
    const player = await playerOrRefuse(ctx, playerCode);
    const place = await placeToDrop(ctx, leagueId, team._id, player);
    await dropAndTell(ctx, league, team, place, { ...player, gone: hasLeft(player) }, email, { deadlines, now, letter: true });
    await lineupAfterDrop(ctx, leagueId, team._id, player.code);
    return null;
  },
});

/** The squad place of the player the manager's team drops, by itself or for a pickup: refused
 *  unless he is in its squad and not held in a trade under review. */
export async function placeToDrop(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, player: { code: number; name: string }): Promise<Doc<"squadPlayers">> {
  const place = await placeOf(ctx, leagueId, player.code);
  if (place === null || place.teamId !== teamId) refuse(dropRefusals.notYours(player.name));
  if ((await heldInReview(ctx, leagueId)).has(player.code)) refuse(dropRefusals.held(player.name));
  return place;
}

const waiverState = v.union(
  v.object({ kind: v.literal("owned"), teamId: v.id("teams"), teamName: v.string() }),
  /** On waivers: a run may take him from `claimableFrom` on (waiverRun.ts). One nobody drafted reads
   *  so from the draft's end, before the job that puts him there has run (S08.38). */
  v.object({ kind: v.literal("onWaivers"), claimableFrom: v.number() }),
  v.object({ kind: v.literal("freeAgent") }),
);
export type WaiverState = Infer<typeof waiverState>;

/** A player's waiver state in the league: on a team, on waivers until a run may take him, or a
 *  free agent. Anyone with a part in the league sees it. */
export const stateOf = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: waiverState,
  handler: async (ctx, { leagueId, playerCode }): Promise<WaiverState> => {
    await memberOf(ctx, leagueId);
    if ((await playerByCode(ctx, playerCode)) === null) refuse(refusals.noPlayer);
    const place = await placeOf(ctx, leagueId, playerCode);
    if (place !== null) return { kind: "owned", teamId: place.teamId, teamName: (await teamIn(ctx, leagueId, place.teamId)).name };
    const onWaivers = await unownedOnWaivers(ctx, leagueId)(playerCode);
    return onWaivers === null ? { kind: "freeAgent" } : { kind: "onWaivers", ...onWaivers };
  },
});

const cardAction = v.union(
  /** Nothing to do: he is on another team or, on none, has left the Premier League, or the caller
   *  runs no team in the league. */
  v.object({ kind: v.literal("none") }),
  /** He is in the caller's squad: when he was picked up as a free agent, if he was (`pickedUpAt`, the
   *  churn rule's), and whether he has left the Premier League, so the browser can say where a drop
   *  would send him at its minute (runsAhead.ts `dropGoesAt`, #4516). */
  v.object({ kind: v.literal("drop"), pickedUpAt: v.union(v.number(), v.null()), gone: v.boolean() }),
  /** On waivers, from when a run may take him. The run that can first take him moves with the
   *  clock, which this query doesn't take, so the browser works it out at its minute from
   *  waiverClock.ts's `clockOf` and adds it (`CardAction`, #2008), with that run's bid order.
   *  Where the caller's team won a bid at a run, the latest gameweek ended when it did, as the
   *  order's winners hold it (waiverOrder.ts), so the browser can say whether it bids last (#2648).
   *  `bids` are his team's bids on him still waiting, first first, each naming who it drops, if
   *  anyone: more than one where each drops someone else (S08.32). `promised` are the codes of his
   *  squad's men in a trade under review, whom a bid can't drop unless it is stopped (S08.57). */
  v.object({
    kind: v.literal("claim"),
    claimableFrom: v.number(),
    squad: v.array(namedPlayer),
    full: v.boolean(),
    won: v.union(v.object({ gameweek: v.union(v.number(), v.null()) }), v.null()),
    bids: v.array(v.object({ claimId: v.id("waiverClaims"), dropName: v.union(v.string(), v.null()) })),
    promised: v.array(v.number()),
  }),
  v.object({ kind: v.literal("pickUp"), squad: v.array(namedPlayer), full: v.boolean() }),
  /** Nobody drafted him and he is still to go on waivers: neither signed nor bid on yet (S08.38). */
  v.object({ kind: v.literal("held") }),
  /** A free agent, one on waivers or the caller's own man before the league's draft is over: none
   *  is signed, bid on or dropped until it is (S08.1). */
  v.object({ kind: v.literal("notDrafted") }),
);
export type HeldCardAction = Infer<typeof cardAction>;
/** The card's action as the screens show it: on waivers, `firstRun` is the run that can first take
 *  him, still to come, and the gameweek whose lock it may fall in (runsAhead.ts `firstRunTaking`),
 *  or null with no run times set; `closed`, whether bids on him have closed until it is made (`bidsClosedAt`); `order`, the bid order that run settles by (`orderAt`); `wonBid`, whether a bid the caller's team won still holds it at
 *  the back of the order. `shut`, on a drop, claim or pickup, whether it is the waiver lock, from the
 *  deadline until the gameweek's last match is over (spec/08), so none can be made; left out, it isn't. */
export type CardAction =
  | Extract<HeldCardAction, { kind: "none" | "held" | "notDrafted" }>
  | ({ kind: "drop"; goes: DropGoes } & Shut)
  | (Extract<HeldCardAction, { kind: "pickUp" }> & Shut)
  | (Omit<Extract<HeldCardAction, { kind: "claim" }>, "claimableFrom" | "won"> & Shut & { firstRun: RunAhead | null; closed: boolean; order: WaiverOrderType; wonBid: boolean });
type Shut = { shut?: boolean };
/** Where a drop sends him: onto waivers, straight back to the free agents, or to nobody, as he has
 *  left the Premier League (runsAhead.ts `dropGoesAt`). */
export type DropGoes = "waivers" | "freeAgent" | "gone";

/** What the player card offers the caller on this player (spec/12, the player card's actions;
 *  spec/08): drop him from his own squad, claim him off waivers or pick him up as a free agent,
 *  with the caller's squad, by name, to name who goes, as he must once it is `full` (`S08.19`). Before the league's draft is over, none
 *  is offered (S08.1, as `waiversOpenFor` refuses it); past that, whether the change is open now is
 *  the mutation's to judge, so its refusal says why. */
export const cardActionOn = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: cardAction,
  handler: async (ctx, { leagueId, playerCode }): Promise<HeldCardAction> => {
    const { team } = await memberOf(ctx, leagueId);
    const player = await playerByCode(ctx, playerCode);
    if (!team || player === null) return { kind: "none" };
    const place = await placeOf(ctx, leagueId, playerCode);
    if (place !== null && place.teamId !== team._id) return { kind: "none" };
    // One who has left the Premier League is no free agent, and a bid on him is refused even while he
    // is still on waivers: nothing to do (#1469, S15.3).
    if (place === null && hasLeft(player)) return { kind: "none" };
    if (!(await draftIsOver(ctx, leagueId))) return { kind: "notDrafted" };
    if (place !== null) return { kind: "drop", pickedUpAt: place.pickedUpAt ?? null, gone: hasLeft(player) };
    const onWaivers = await waiverRowOf(ctx, leagueId, playerCode);
    if (onWaivers === null && (await undraftedDueIn(ctx, leagueId)) !== null) return { kind: "held" };
    const places = await squadOf(ctx, team._id);
    const full = squadIsFull(places.length, squadMaximumOf(await squadRulesNow(ctx, leagueId)));
    const { held } = await heldOrNot(ctx, places);
    const squad = held.map(({ player }) => ({ playerCode: player.code, playerName: player.name })).sort((one, other) => one.playerName.localeCompare(other.playerName));
    if (onWaivers === null) return { kind: "pickUp", squad, full };
    const orderRow = await waiverOrderRow(ctx, leagueId);
    const won = orderRow !== null && orderRow.winners.includes(team._id) ? { gameweek: orderRow.gameweek } : null;
    const onHim = (await claimsOf(ctx, leagueId, team._id)).filter((claim) => claim.playerCode === playerCode);
    const bids = await Promise.all(onHim.map(async ({ _id, dropCode }) => ({ claimId: _id, dropName: dropCode === null ? null : await claimedName(ctx, dropCode) })));
    const inReview = await heldInReview(ctx, leagueId);
    const promised = squad.flatMap(({ playerCode }) => (inReview.has(playerCode) ? [playerCode] : []));
    return { kind: "claim", claimableFrom: onWaivers.claimableFrom, squad, full, won, bids, promised };
  },
});
