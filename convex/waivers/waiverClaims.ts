import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { undraftedDueIn } from "../draft/draftRow";
import { fileLetter } from "../mail/letters";
import { claimWithdrawnLetter } from "../mail/waiverLetterWords";
import { leaguePositions } from "../positions/positionTables";
import { cardLinesIn, positionedIn } from "../positions/playerLines";
import { positionsNow } from "../positions/playerPositions";
import { clubRecord, leaguePosition } from "../schema";
import { squadIsFull } from "../leagues/leagueLimits";
import { managerOf, memberOf, ownTeamOrNone, playerOrRefuse, powersIn, refuse, teamsOf } from "../shared/leagueAccess";
import { clubById, clubOf, hasLeft, heldPlayerById, playerById } from "../football/clubs/players";
import { lastGameweeksTotals, periodPointsIn } from "../scouting/period";
import { PERIOD_GAMEWEEKS } from "../scouting/periods";
import { placeOf, squadOf } from "../squads/squadPlace";
import { squadRefusals } from "../squads/squads";
import { seasonRules } from "../rules/rulesHistory";
import { squadRulesNow } from "../shared/squadRulesNow";
import { squadMaximumOf } from "../rules/squadMaximums";
import { heldInReview } from "../trades/tradeClose";
import { bidsClosedWords } from "./bidsClosedWords";
import { waiverRowOf } from "../shared/onWaivers";
import { bidsClosedAt, firstRunsAt, type RunAhead } from "../shared/runsAhead";
import { claimedName, claimsOf, leagueClaims, unheldClaimWords } from "./claimRows";
import { undraftedHeldWords } from "./undraftedWords";
import { outOfLockFor, waiversOpenFor } from "./waiverLock";
import { bidsLockedWords } from "./waiverLockWords";
import { CLAIMS_PER_TEAM_MOST } from "./waiverLimits";
import { waiverClockOf } from "./waiverClock";
import { dropRefusals } from "./waivers";

// A manager's waiver claims (#1198, spec/08 Waivers and free agency): as many as he likes, ranked,
// each for a player on waivers and, with a full squad, naming who he drops if it succeeds. He puts
// one in, withdraws it, changes who it drops, the claim keeping its rank (Craig, 6 Nov 2026, on
// #1200: "Change the drop on the claim"), and ranks them again; the run (waiverRun.ts) tries them. No claim is put in
// from the deadline until the gameweek's last match is over, nor until the draft is over. A manager
// sees only his own pending claims; the commissioner sees everyone's.

export const claimRefusals = {
  notDrafted: dropRefusals.notDrafted,
  locked: bidsLockedWords,
  notOnWaivers: (name: string) => `${name} isn't up for bids.`,
  closed: bidsClosedWords,
  playerGone: squadRefusals.playerGone,
  noPosition: (name: string) => `${name} has no position yet.`,
  dropNotYours: dropRefusals.notYours,
  mustDrop: "Your squad is full: choose who to drop.",
  twice: "You have that bid in already.",
  tooMany: `You have ${CLAIMS_PER_TEAM_MOST} bids in, the most a team can: withdraw one before putting in another.`,
  notYours: "That bid isn't one of yours still waiting.",
  claimsChanged: "Your bids changed since you opened them, so their order wasn't saved.",
};

/** Withdraws every pending claim of the team whose manager has just been removed or left, so none
 *  is tried for a team nobody runs and the next manager starts with none (Craig, 11 Nov 2026, on #1464). */
export async function withdrawClaimsOfTeam(ctx: MutationCtx, team: Doc<"teams">): Promise<void> {
  for (const claim of await claimsOf(ctx, team.leagueId, team._id)) await ctx.db.delete("waiverClaims", claim._id);
}

/** Withdraws every pending claim in the league for a player in `left`, each just gone from the
 *  Premier League, telling its manager (S08.24, Craig, 14 Nov 2026, on #2200). */
export async function withdrawClaimsForLeavers(ctx: MutationCtx, league: Doc<"leagues">, left: ReadonlySet<number>): Promise<void> {
  for (const claim of await leagueClaims(ctx, league._id)) {
    if (!left.has(claim.playerId)) continue;
    await ctx.db.delete("waiverClaims", claim._id);
    await fileLetter(ctx, league, "waivers", [claim.by], claimWithdrawnLetter(await claimedName(ctx, claim.playerId)));
  }
}

/** After an undo, withdraws each pending claim in the league for a player who left the Premier
 *  League while it was frozen, telling its manager: the sync marks him gone once and leaves a
 *  frozen league alone, so it is done here (S08.24, #4371; offers: `cancelOffersHoldingGone`). */
export async function withdrawClaimsHoldingGone(ctx: MutationCtx, league: Doc<"leagues">): Promise<void> {
  const left = new Set<number>();
  for (const code of new Set((await leagueClaims(ctx, league._id)).map((claim) => claim.playerId))) {
    // No row means no departure to act on, as in `cancelOffersHoldingGone`.
    const player = await playerById(ctx, code);
    if (player !== null && hasLeft(player)) left.add(code);
  }
  if (left.size > 0) await withdrawClaimsForLeavers(ctx, league, left);
}

/** The manager claims a player on waivers, last of his claims, naming who he drops if it succeeds,
 *  if anyone; never one with no position yet (`S08.36`), nor one whose run's minute has passed but
 *  is still to be made (`S08.39`). Its id. Refused while his team has CLAIMS_PER_TEAM_MOST in (Craig, 11 Nov 2026, #1609). */
export const putIn = mutation({
  args: { leagueId: v.id("leagues"), playerId: v.number(), dropPlayerId: v.union(v.number(), v.null()) },
  returns: v.id("waiverClaims"),
  handler: async (ctx, { leagueId, playerId, dropPlayerId }) => {
    const { email, team } = await managerOf(ctx, leagueId);
    const { deadlines, now } = await waiversOpenFor(ctx, leagueId, claimRefusals);
    const player = await playerOrRefuse(ctx, playerId);
    const onWaivers = await waiverRowOf(ctx, leagueId, playerId);
    if (onWaivers === null) {
      const held = (await placeOf(ctx, leagueId, playerId)) === null && (await undraftedDueIn(ctx, leagueId)) !== null;
      refuse(held ? undraftedHeldWords(player.name) : claimRefusals.notOnWaivers(player.name));
    }
    if (hasLeft(player)) refuse(claimRefusals.playerGone(player.name));
    if (!(await (await positionedIn(ctx, leagueId))(playerId))) refuse(claimRefusals.noPosition(player.name));
    const clock = await waiverClockOf(ctx, leagueId, await seasonRules(ctx, leagueId), deadlines, now);
    if (bidsClosedAt(firstRunsAt(clock, now)(onWaivers.claimableFrom), now)) refuse(claimRefusals.closed(player.name));
    await checkDrop(ctx, leagueId, team._id, dropPlayerId);
    const claims = await claimsOf(ctx, leagueId, team._id);
    if (claims.some((claim) => claim.playerId === playerId && claim.dropPlayerId === dropPlayerId)) refuse(claimRefusals.twice);
    if (claims.length >= CLAIMS_PER_TEAM_MOST) refuse(claimRefusals.tooMany);
    const rank = (claims.at(-1)?.rank ?? -1) + 1;
    return await ctx.db.insert("waiverClaims", { leagueId, teamId: team._id, playerId, dropPlayerId, rank, by: email });
  },
});

/** Refused unless a claim's drop is in the team's squad, or it names nobody and the squad has room
 *  (`S08.19`). */
async function checkDrop(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, dropPlayerId: number | null): Promise<void> {
  if (dropPlayerId === null) {
    if (squadIsFull((await squadOf(ctx, teamId)).length, squadMaximumOf(await squadRulesNow(ctx, leagueId)))) refuse(claimRefusals.mustDrop);
    return;
  }
  const drop = await playerOrRefuse(ctx, dropPlayerId);
  if ((await placeOf(ctx, leagueId, dropPlayerId))?.teamId !== teamId) refuse(claimRefusals.dropNotYours(drop.name));
}

/** The manager's claim, or the refusal that it isn't one of his. */
async function ownClaim(ctx: QueryCtx, leagueId: Id<"leagues">, claimId: Id<"waiverClaims">) {
  const { team } = await managerOf(ctx, leagueId);
  const claim = await ctx.db.get("waiverClaims", claimId);
  if (claim === null || claim.leagueId !== leagueId || claim.teamId !== team._id) refuse(claimRefusals.notYours);
  return claim;
}

/** The manager withdraws one of his pending claims: in the lock too, only new claims being shut
 *  there (Craig, 11 Nov 2026, on #1590), as for `rank`. */
export const withdraw = mutation({
  args: { leagueId: v.id("leagues"), claimId: v.id("waiverClaims") },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimId }) => {
    await ctx.db.delete("waiverClaims", (await ownClaim(ctx, leagueId, claimId))._id);
    return null;
  },
});

/** The manager changes who one of his pending claims drops if it succeeds, or names nobody; the
 *  claim keeps its rank. Refused as putting one in is: in the lock, for a player not in his squad,
 *  or when it would match another of his claims. */
export const changeDrop = mutation({
  args: { leagueId: v.id("leagues"), claimId: v.id("waiverClaims"), dropPlayerId: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimId, dropPlayerId }) => {
    const claim = await ownClaim(ctx, leagueId, claimId);
    await outOfLockFor(ctx, leagueId, claimRefusals.locked);
    await checkDrop(ctx, leagueId, claim.teamId, dropPlayerId);
    const others = (await claimsOf(ctx, leagueId, claim.teamId)).filter(({ _id }) => _id !== claimId);
    if (others.some((other) => other.playerId === claim.playerId && other.dropPlayerId === dropPlayerId)) refuse(claimRefusals.twice);
    await ctx.db.patch("waiverClaims", claimId, { dropPlayerId });
    return null;
  },
});

/** The manager ranks his pending claims again: `claimIds` are all of them, first first. Refused
 *  unless they are, each once: one was put in, withdrawn or tried since the screen read them. */
export const rank = mutation({
  args: { leagueId: v.id("leagues"), claimIds: v.array(v.id("waiverClaims")) },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimIds }) => {
    const { team } = await managerOf(ctx, leagueId);
    const held = new Set((await claimsOf(ctx, leagueId, team._id)).map((claim) => claim._id));
    if (new Set(claimIds).size !== claimIds.length || claimIds.length !== held.size || claimIds.some((id) => !held.has(id))) {
      refuse(claimRefusals.claimsChanged);
    }
    for (const [rank, claimId] of claimIds.entries()) await ctx.db.patch("waiverClaims", claimId, { rank });
    return null;
  },
});

/** How many pending claims the caller's own team has, for the count on My team's Transactions tab
 *  (Craig, 8 Nov 2026, on #1200: "Yes 1 and 2"). The frame asks it on every page, so it answers 0,
 *  never a refusal, for anyone signed out, outside the league or running no team in it. */
export const countMine = query({
  args: { leagueId: v.id("leagues") },
  returns: v.number(),
  handler: async (ctx, { leagueId }) => {
    const own = await ownTeamOrNone(ctx, leagueId);
    return own === null ? 0 : (await claimsOf(ctx, leagueId, own.team._id)).length;
  },
});

/** A player a pending claim names, to claim or to drop, as the Transactions tab lists him. */
const claimedPlayer = v.object({
  playerId: v.number(),
  playerName: v.string(),
  positions: v.array(leaguePosition),
  club: clubRecord,
  /** His points over the last 6 finished gameweeks, as Scouting's period counts them (period.ts),
   *  or null while none of his matches is priced (S12.48). */
  recentPoints: v.union(v.number(), v.null()),
});

const pendingClaim = v.object({
  claimId: v.id("waiverClaims"),
  teamId: v.id("teams"),
  teamName: v.string(),
  /** Whether it is the caller's own team's: the commissioner sees every team's too. */
  yours: v.boolean(),
  claim: claimedPlayer,
  /** Who goes if it succeeds, or null for nobody. */
  drop: v.union(claimedPlayer, v.null()),
  /** Whether who goes is in a trade under review, so it fails unless that is stopped (S08.57). */
  dropPromised: v.boolean(),
  /** From when a run may take the player, or null once he is no longer on waivers, when the next
   *  run fails the claim. The run that can first take him moves with the clock, which this query
   *  doesn't take, so the browser works it out at its minute from waiverClock.ts's `clockOf` and
   *  adds it (`PendingClaim`, #2008). */
  claimableFrom: v.union(v.number(), v.null()),
});
export type HeldPendingClaim = Infer<typeof pendingClaim>;
/** A pending claim as the screens show it: with the run that can first take the player, still to
 *  come, and the gameweek whose lock it may fall in (runsAhead.ts `firstRunTaking`), or once he is no
 *  longer on waivers the next run, which fails it; null with no run times set. */
export type PendingClaim = Omit<HeldPendingClaim, "claimableFrom"> & { run: RunAhead | null };

/** Pending claims, team by team in the order the teams were made, each team's first first: the
 *  caller's own team's, or every team's for whoever runs the league. */
export const pending = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(pendingClaim),
  handler: async (ctx, { leagueId }): Promise<HeldPendingClaim[]> => {
    const { email, league, team } = await memberOf(ctx, leagueId);
    const teams = await teamsOf(ctx, leagueId);
    const shown = powersIn(league, email).runs ? teams : teams.filter(({ _id }) => _id === team?._id);
    const claims = (await Promise.all(shown.map(async (owner) => (await claimsOf(ctx, leagueId, owner._id)).map((claim) => ({ owner, claim }))))).flat();
    const codes = [...new Set(claims.flatMap(({ claim }) => (claim.dropPlayerId === null ? [claim.playerId] : [claim.playerId, claim.dropPlayerId])))];
    const positionsOf = await positionsNow(ctx, leagueId);
    // The last 6 gameweeks' matches and each named man's records in them, so opening it costs a team
    // its own few bids however many teams the site holds.
    const recentPointsOf = await periodPointsIn(ctx, leagueId, await lastGameweeksTotals(ctx, PERIOD_GAMEWEEKS.last6, codes));
    const lineOf = await cardLinesIn(ctx, leagueId);
    const inReview = claims.some(({ claim }) => claim.dropPlayerId !== null) ? await heldInReview(ctx, leagueId) : new Set<number>();
    const described = async (playerId: number) => {
      const player = await heldPlayerById(ctx, playerId, unheldClaimWords(playerId));
      const positions = await positionsOf(playerId);
      const line = await lineOf(playerId);
      return { playerId, playerName: player.name, positions: leaguePositions(positions, line), club: clubOf(await clubById(ctx, player.clubId)), recentPoints: recentPointsOf(playerId, positions, line) };
    };
    return Promise.all(
      claims.map(async ({ owner, claim }) => {
        const onWaivers = await waiverRowOf(ctx, leagueId, claim.playerId);
        return {
          claimId: claim._id,
          teamId: owner._id,
          teamName: owner.name,
          yours: owner._id === team?._id,
          claim: await described(claim.playerId),
          drop: claim.dropPlayerId === null ? null : await described(claim.dropPlayerId),
          dropPromised: claim.dropPlayerId !== null && inReview.has(claim.dropPlayerId),
          claimableFrom: onWaivers?.claimableFrom ?? null,
        };
      }),
    );
  },
});
