import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { draftOf } from "../draft/draftRow";
import { leaguePositionsNow } from "../positions/playerLines";
import { memberOf, runnerOf, teamsOf } from "../shared/leagueAccess";
import { clubsByCode } from "../football/clubs/players";
import { draftCloses, draftClosesOf } from "./draftCloses";
import { leagueOffers } from "./tradeClose";
import { namedPicks, teamNameIn, termsShown, tradedPlayer } from "./tradedPlayers";
import { mayBlock, votersAmong } from "./tradeReviewers";
import { isInTrade } from "./tradeWords";

// The trades the caller reviews, for the Offers tab's To review group (#383; Craig, 10 Nov 2026):
// under a veto, those he may Block, and for the admin every one (S08.28); under a vote, those he may vote Against, with only his own vote
// shown, never the count, until the review ends. A commissioner with no team of his own sees them
// too, so the gate is a member's, not a manager's. And every trade in review, for League settings
// (#2504).

/** What the caller may do to a trade he reviews: Block it, vote Against it, or take his Against
 *  back. */
const yourReview = v.union(
  v.literal("block"),
  v.literal("against"),
  v.literal("takeBack"),
);
export type YourReview = Infer<typeof yourReview>;

const tradeToReview = v.object({
  offerId: v.id("tradeOffers"),
  /** The two teams, whose squads' figures its panel reads (S08.53). */
  fromTeamId: v.id("teams"),
  toTeamId: v.id("teams"),
  fromTeamName: v.string(),
  toTeamName: v.string(),
  /** The players going from the offer's maker, and those coming back. */
  gives: v.array(tradedPlayer),
  gets: v.array(tradedPlayer),
  picks: namedPicks,
  note: v.union(v.string(), v.null()),
  reviewEndsAt: v.number(),
  /** A pick trade's draft, whose start closes it, as the Trades screen has it (S04.4); null for players. */
  draft: draftCloses,
  yours: yourReview,
});
export type TradeToReview = Infer<typeof tradeToReview>;

/** What `email` may do to the trade in review, or null if he doesn't review it: `teams` are the
 *  league's. */
function yoursOn(
  teams: readonly Doc<"teams">[],
  offer: Doc<"tradeOffers">,
  email: string,
): YourReview | null {
  if (offer.review === undefined) return null;
  const { reviewer } = offer.review;
  if (reviewer.kind === "veto") return mayBlock(reviewer, email) ? "block" : null;
  if (!votersAmong(teams, offer).includes(email)) return null;
  return reviewer.against.includes(email) ? "takeBack" : "against";
}

/** Whether the trade in review waits on `email`, for Mail's Needs you: he is its vetoer, or can
 *  still vote on it, not yet Against (S08.47); `teams` are the league's. Pure. */
export function reviewWaitsOn(teams: readonly Doc<"teams">[], offer: Doc<"tradeOffers">, email: string): boolean {
  const reviewer = offer.review?.reviewer;
  if (reviewer === undefined) return false;
  return reviewer.kind === "veto" ? reviewer.by === email : yoursOn(teams, offer, email) === "against";
}

/** How many of the league's trades in review `email` may block or can still vote on, for Home's
 *  Run the league (S08.47). */
export async function tradesToReview(ctx: QueryCtx, leagueId: Id<"leagues">, email: string): Promise<number> {
  const teams = await teamsOf(ctx, leagueId);
  const offers = await leagueOffers(ctx, leagueId);
  return offers.filter((offer) => {
    const yours = yoursOn(teams, offer, email);
    return yours === "block" || yours === "against";
  }).length;
}

/** The trades in review the caller reviews, the soonest to end first. */
export const toReview = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(tradeToReview),
  handler: async (ctx, { leagueId }) => {
    const { email } = await memberOf(ctx, leagueId);
    const teams = await teamsOf(ctx, leagueId);
    const nameOf = (teamId: Id<"teams">) => teamNameIn(teams, teamId, "A trade in review");
    const positionsOf = await leaguePositionsNow(ctx, leagueId);
    const clubOf = clubsByCode(ctx);
    const draft = await draftOf(ctx, leagueId);
    const shown: TradeToReview[] = [];
    for (const offer of await leagueOffers(ctx, leagueId)) {
      const yours = yoursOn(teams, offer, email);
      if (yours === null || offer.review === undefined) continue;
      shown.push({
        offerId: offer._id,
        fromTeamId: offer.fromTeamId,
        toTeamId: offer.toTeamId,
        fromTeamName: nameOf(offer.fromTeamId),
        toTeamName: nameOf(offer.toTeamId),
        ...(await termsShown(ctx, offer, positionsOf, clubOf)),
        note: offer.note ?? null,
        reviewEndsAt: offer.review.endsAt,
        draft: draftClosesOf(offer, draft),
        yours,
      });
    }
    return shown.sort((one, other) => one.reviewEndsAt - other.reviewEndsAt);
  },
});

const tradeInReview = v.object({
  offerId: v.id("tradeOffers"),
  fromTeamName: v.string(),
  toTeamName: v.string(),
  reviewEndsAt: v.number(),
  /** A pick trade's draft, whose start closes it (S04.4); null for players. */
  draft: draftCloses,
  /** Whether Offers shows it to the caller, who reviews it or whose team is in it, so it opens. */
  opens: v.boolean(),
});
export type TradeInReview = Infer<typeof tradeInReview>;

/** Every trade in review in the league, the soonest to end first, for League settings' In review
 *  widget, those the caller can't review among them (Craig, 17 Nov 2026, on #2504: "Every trade in
 *  review in the league"). */
export const inLeague = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(tradeInReview),
  handler: async (ctx, { leagueId }) => {
    const { email } = await runnerOf(ctx, leagueId);
    const teams = await teamsOf(ctx, leagueId);
    const nameOf = (teamId: Id<"teams">) => teamNameIn(teams, teamId, "A trade in review");
    const ownTeamId = teams.find((team) => team.managerEmail === email)?._id;
    const draft = await draftOf(ctx, leagueId);
    const shown: TradeInReview[] = [];
    for (const offer of await leagueOffers(ctx, leagueId)) {
      if (offer.review === undefined) continue;
      shown.push({
        offerId: offer._id,
        fromTeamName: nameOf(offer.fromTeamId),
        toTeamName: nameOf(offer.toTeamId),
        reviewEndsAt: offer.review.endsAt,
        draft: draftClosesOf(offer, draft),
        opens: isInTrade(offer, ownTeamId) || yoursOn(teams, offer, email) !== null,
      });
    }
    return shown.sort((one, other) => one.reviewEndsAt - other.reviewEndsAt);
  },
});
