import { v, type Infer } from "convex/values";
import type { closedWhy } from "../schema";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { scheduleHeartbeat, timedJobsOn } from "../heartbeats/heartbeat";
import { hasLeft, playerByCode } from "../football/clubs/players";
import { fileLetter } from "../mail/letters";
import { offerClosedLetter, type OfferClosed } from "../mail/tradeLetterWords";
import { takeAllOrThrow } from "../shared/cappedRead";
import { deadlinePassedSince, latestBegun, nextDeadline, type LeagueDeadlines } from "../gameweeks/deadline";
import { checkAgainAt, forgetChecks, leaguesDue, NEVER_DUE } from "../leagues/leagueChecks";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { MINUTE_MS } from "../shared/time";
import { leagueOpens } from "../leagues/leagueOpens";
import { teamIn } from "../shared/leagueAccess";
import { OFFERS_PER_TEAM_MOST } from "./tradeLimits";
import { onAutoTeam } from "../lineup/autoTeamSwitch";
import { tradeDeadlineInForce, tradesShut } from "./tradeShut";
import type { TradesShut } from "./tradeShutWords";
import { isInTrade, leagueOf, managersOf, playersIn, tradedName, tradeSenderOf, tradeWordsOf } from "./tradeWords";

// Closing trade offers (spec/08 Trades; #383). An open offer closes, with a letter to both
// managers saying why, when it is withdrawn, rejected or countered; at the next deadline if nobody
// answers it; when the trade deadline passes or a break starts; when either team goes on the auto
// team; and the moment one of its players leaves his squad, by a drop, a claim, a pickup, the
// commissioner or another trade (Craig, 6 Nov 2026). A trade already accepted and in review isn't
// closed by any of these: it finishes its review (tradeReview.ts). A player leaving the Premier
// League cancels an offer holding him, in review too (S08.25, #2200). Its players are held meanwhile:
// they can't be dropped, and an accepted trade can't take them. Nothing closes while the league is
// frozen for deletion; an offer due meanwhile closes at the cron's first check after an undo (#1493).

/** How often the cron closes the offers whose deadline has passed: Claude's choice, so an offer
 *  closes at most this late, and is refused as closed meanwhile. */
export const OFFER_CHECK_EVERY = { minutes: 5 } as const;

/** The most offers open or in review that one read of a league's takes: every team at its ceiling
 *  of open offers (#1609), and as many again for those in review or waiting on the cron after a
 *  deadline, so drops, pickups, trades and the waiver run never meet it. Past it a read throws
 *  rather than leave offers out. */
export const OFFERS_READ_MOST = 2 * MOST_TEAMS * OFFERS_PER_TEAM_MOST;

/** Every offer open or in review in the league. */
export function leagueOffers(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"tradeOffers">[]> {
  return takeAllOrThrow(
    ctx.db.query("tradeOffers").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)),
    OFFERS_READ_MOST,
    `League ${leagueId} has more than ${OFFERS_READ_MOST} trade offers, so they can't all be read`,
  );
}

/** Ends an offer that didn't go through: it leaves the open offers and is kept, with why, for the
 *  Trades screen's Closed offers. Its letters are the caller's. */
export async function endOffer(ctx: MutationCtx, offer: Doc<"tradeOffers">, why: Infer<typeof closedWhy>): Promise<void> {
  await ctx.db.delete("tradeOffers", offer._id);
  const { leagueId, fromTeamId, toTeamId, gives, gets, picks, note, by, madeAt } = offer;
  await ctx.db.insert("closedTradeOffers", {
    leagueId,
    fromTeamId,
    toTeamId,
    gives,
    gets,
    ...(picks === undefined ? {} : { picks }),
    ...(note === undefined ? {} : { note }),
    by,
    madeAt,
    closedAt: Date.now(),
    why,
  });
}

/** Closes an open offer, telling both managers why: the copy to `by`, who closed it, filed read. */
export async function closeOffer(ctx: MutationCtx, offer: Doc<"tradeOffers">, closed: OfferClosed, by?: string): Promise<void> {
  const words = await tradeWordsOf(ctx, offer);
  await endOffer(ctx, offer, closed.why);
  const league = await leagueOf(ctx, offer.leagueId);
  const sender = await tradeSenderOf(ctx, league, offer, by);
  await fileLetter(ctx, league, "trade", await managersOf(ctx, offer), offerClosedLetter(words, closed), { readBy: by, sender, cameToNothing: true });
}

/** Whether a deadline of the league's has passed since the offer was made: unanswered, it is closed. */
export const deadlinePassed = (offer: Doc<"tradeOffers">, deadlines: LeagueDeadlines, now: number) =>
  deadlinePassedSince(deadlines, offer.madeAt, now);

/** `deadlinePassed` for a read, which can't take the clock: whether a deadline recorded as passed
 *  (../gameweeks/passedDeadlines.ts, recorded as it passes) falls since the offer was made, so Mail
 *  stops showing it as open before the cron clears it (S16.8, #4197). */
export const deadlinePassedAsRecorded = (offer: Doc<"tradeOffers">, passed: LeagueDeadlines) =>
  deadlinePassed(offer, passed, Number.POSITIVE_INFINITY);

/** Closes each open offer holding a player who just left `teamId`'s squad. `offers` is the league's,
 *  read once by a caller that closes many times (the waiver run): each closed here is taken out of it. */
export async function closeOffersHolding(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  playerCodes: readonly number[],
  offers?: Set<Doc<"tradeOffers">>,
): Promise<void> {
  const left = new Set(playerCodes);
  const { name: teamName } = await teamIn(ctx, leagueId, teamId);
  for (const offer of offers ?? (await leagueOffers(ctx, leagueId))) {
    if (offer.review !== undefined) continue;
    const gone = playersIn(offer).find((code) => left.has(code));
    if (gone === undefined) continue;
    await closeOffer(ctx, offer, { why: "playerLeft", playerName: await tradedName(ctx, gone), teamName });
    offers?.delete(offer);
  }
}

/** Cancels each offer in the league, open or in review, holding a player in `left`, each just gone
 *  from the Premier League: its review's timer goes with it, and both managers are told (S08.25,
 *  Craig, 14 Nov 2026, on #2200). */
export async function cancelOffersHoldingLeavers(ctx: MutationCtx, leagueId: Id<"leagues">, left: ReadonlySet<number>): Promise<void> {
  for (const offer of await leagueOffers(ctx, leagueId)) {
    const gone = playersIn(offer).find((code) => left.has(code));
    if (gone === undefined) continue;
    if (offer.review !== undefined) await ctx.scheduler.cancel(offer.review.scheduledId);
    await closeOffer(ctx, offer, { why: "leftPremierLeague", playerName: await tradedName(ctx, gone) });
  }
}

/** After an undo, cancels each offer in the league, open or in review, holding a player who left
 *  the Premier League while it was frozen: the sync marks him gone once and leaves a frozen league
 *  alone, so it is done here, before any review's clock restarts (S08.25, #4350). */
export async function cancelOffersHoldingGone(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const left = new Set<number>();
  for (const code of new Set((await leagueOffers(ctx, leagueId)).flatMap(playersIn))) {
    const player = await playerByCode(ctx, code);
    // No row means no departure to act on: the player table holds every squad's codes, and a
    // missing one already shows as the "data gone wrong" row on the screen.
    if (player !== null && hasLeft(player)) left.add(code);
  }
  if (left.size > 0) await cancelOffersHoldingLeavers(ctx, leagueId, left);
}

/** Closes each open offer to or from the team, which just went on the auto team. */
export async function closeOffersOfTeam(ctx: MutationCtx, team: Doc<"teams">): Promise<void> {
  for (const offer of await leagueOffers(ctx, team.leagueId)) {
    if (offer.review === undefined && isInTrade(offer, team._id)) {
      await closeOffer(ctx, offer, { why: "autoTeam", teamName: team.name });
    }
  }
}

/** The players, by code, in a trade in review among `offers`: each is held until it finishes. */
export function heldAmong(offers: readonly Doc<"tradeOffers">[]): Set<number> {
  return new Set(offers.flatMap((offer) => (offer.review === undefined ? [] : playersIn(offer))));
}

/** The players held in the league (`heldAmong`). Read once and checked per player, so the league's
 *  offers aren't read again for each (#1539). */
export async function heldInReview(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Set<number>> {
  return heldAmong(await leagueOffers(ctx, leagueId));
}

/** Why an open offer should be closed at `now`, if it should: the deadline has passed since it was
 *  made, the trade deadline has passed, or a team in it is on the auto team. */
async function closingReason(
  ctx: QueryCtx,
  offer: Doc<"tradeOffers">,
  shut: TradesShut,
  deadlines: LeagueDeadlines,
  now: number,
): Promise<OfferClosed | null> {
  if (shut === "tradeDeadline") return { why: shut };
  if (deadlinePassed(offer, deadlines, now)) return { why: "deadline" };
  for (const teamId of [offer.fromTeamId, offer.toTeamId]) {
    const team = await ctx.db.get("teams", teamId);
    if (team !== null && onAutoTeam(team)) return { why: "autoTeam", teamName: team.name };
  }
  return null;
}

/** The cron's: asks each league whose offers are due a look (../leagues/leagueChecks.ts, #1998) to
 *  close those whose time is up, each league in its own transaction (#1558), so the offers cap is
 *  each league's, never the platform's (#1539), and an offer one league can't close never holds up
 *  another's. */
export const closeDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!timedJobsOn()) return null;
    for (const leagueId of await leaguesDue(ctx, "offers", Date.now())) {
      await ctx.scheduler.runAfter(0, internal.trades.tradeClose.closeLeagueDue, { leagueId });
    }
    await scheduleHeartbeat(ctx, "tradeOffers", OFFER_CHECK_EVERY);
    return null;
  },
});

/** Closes each open offer of the league whose time is up, as `closeDue` asks, then sets when its
 *  offers are next looked at. A league gone closes nothing, and one frozen for deletion nothing
 *  until an undo wakes it (#1493); a league with no open offer waits for one to be made. */
export const closeLeagueDue = internalMutation({
  // `now` is passed only by an e2e test, to run as if it were then (../e2e/runJobNow.ts).
  args: { leagueId: v.id("leagues"), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, now = Date.now() }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) {
      await forgetChecks(ctx, leagueId);
      return null;
    }
    const open = leagueOpens(league) ? (await leagueOffers(ctx, leagueId)).filter((offer) => offer.review === undefined) : [];
    if (open.length === 0) {
      await checkAgainAt(ctx, leagueId, "offers", NEVER_DUE);
      return null;
    }
    const deadlines = await leagueDeadlines(ctx, leagueId);
    const shut = await tradesShut(ctx, league, deadlines, now);
    let left = 0;
    for (const offer of open) {
      const closed = await closingReason(ctx, offer, shut, deadlines, now);
      if (closed !== null) await closeOffer(ctx, offer, closed);
      else left += 1;
    }
    await checkAgainAt(ctx, leagueId, "offers", left === 0 ? NEVER_DUE : await nextOffersCheck(ctx, leagueId, shut, deadlines, now));
    return null;
  },
});

/** When a league's open offers, none closing at `now`, are next worth a look: the next deadline,
 *  when each closes unanswered (spec/08), as do they all once the trade deadline passes or a
 *  break starts, both at a deadline. But through the trade deadline's gameweek they close as its
 *  last match is over, and through a live draft that gameweek may end unseen, neither known ahead,
 *  so each is looked at on the cron's next pass. A team going on the auto team closes its offers
 *  at once (`closeOffersOfTeam`). */
async function nextOffersCheck(ctx: QueryCtx, leagueId: Id<"leagues">, shut: TradesShut, deadlines: LeagueDeadlines, now: number): Promise<number> {
  const begun = latestBegun(deadlines, now);
  if (shut === "draftLive" || (begun !== null && begun === (await tradeDeadlineInForce(ctx, leagueId, deadlines, now)))) {
    return now + OFFER_CHECK_EVERY.minutes * MINUTE_MS;
  }
  return nextDeadline(deadlines, now)?.at ?? NEVER_DUE;
}
