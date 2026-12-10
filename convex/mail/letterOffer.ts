import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { latestBegun } from "../gameweeks/deadline";
import { positionsNow } from "../positions/playerPositions";
import { callerEmail, refuse, teamsOf } from "../shared/leagueAccess";
import { clubsByCode } from "../shared/players";
import { termsShown } from "../trades/tradeScreen";
import { namedPicks, teamNameIn, tradedPlayer } from "../trades/tradedPlayers";
import { managersAmong, namedReviewer, reviewUnder, screenReviewer } from "../trades/tradeReviewers";
import { offerCloses, tradeRulesOnceBegun } from "../trades/tradeShut";
import { offerOf } from "./letterShape";
import { mailRefusals } from "./mail";

// A trade offer letter's offer, laid out as the approved picture has it (docs/design/approved/mail,
// The open letter; #2970): both sides, the note, when it closes and how it is reviewed.

const letterOffer = v.object({
  /** The reader's team, so the screen tells You get from You give. */
  myTeamId: v.id("teams"),
  fromTeamId: v.id("teams"),
  fromTeamName: v.string(),
  toTeamId: v.id("teams"),
  toTeamName: v.string(),
  gives: v.array(tradedPlayer),
  gets: v.array(tradedPlayer),
  picks: namedPicks,
  note: v.union(v.string(), v.null()),
  /** When it closes unanswered, as Trades has it (tradeScreen.ts's `closes`). */
  closes: v.union(v.object({ gameweek: v.number(), at: v.union(v.number(), v.null()) }), v.null()),
  /** Who would review it once accepted; null when the league doesn't review trades. */
  reviewer: v.union(screenReviewer, v.null()),
});
export type LetterOffer = Infer<typeof letterOffer>;

/** The offer the signed-in person's letter links to, while it is still open and they manage a team
 *  in it; null once it is answered, closed or in review, when the letter's plain text stands. Its
 *  close and review are judged by the rules in force when it was made: it closes by the next
 *  deadline, before a new gameweek can bring in another rule. */
export const offer = query({
  args: { letterId: v.id("letters") },
  returns: v.union(letterOffer, v.null()),
  handler: async (ctx, { letterId }): Promise<LetterOffer | null> => {
    const email = await callerEmail(ctx);
    const letter = await ctx.db.get("letters", letterId);
    if (letter === null || letter.to !== email) refuse(mailRefusals.noLetter);
    const offerId = offerOf(letter.link);
    const offer = offerId === undefined ? null : await ctx.db.get("tradeOffers", offerId);
    if (offer === null || offer.review !== undefined) return null;
    const league = await ctx.db.get("leagues", offer.leagueId);
    const teams = await teamsOf(ctx, offer.leagueId);
    const mine = teams.find((team) => (team._id === offer.fromTeamId || team._id === offer.toTeamId) && team.managerEmail === email);
    if (league === null || mine === undefined) return null;
    const deadlines = await leagueDeadlines(ctx, offer.leagueId);
    const { deadline, review } = await tradeRulesOnceBegun(ctx, offer.leagueId, latestBegun(deadlines, offer.madeAt));
    const reviewWords = reviewUnder(review, league, managersAmong(teams, offer));
    const nameOf = (teamId: typeof mine._id) => teamNameIn(teams, teamId, `Trade offer ${offer._id}`);
    const { gives, gets, picks } = await termsShown(ctx, offer, await positionsNow(ctx, offer.leagueId), clubsByCode(ctx));
    return {
      myTeamId: mine._id,
      fromTeamId: offer.fromTeamId,
      fromTeamName: nameOf(offer.fromTeamId),
      toTeamId: offer.toTeamId,
      toTeamName: nameOf(offer.toTeamId),
      gives,
      gets,
      picks,
      note: offer.note ?? null,
      closes: offerCloses(deadlines, offer.madeAt, deadline),
      reviewer: reviewWords === null ? null : namedReviewer(league, reviewWords),
    };
  },
});
