import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { latestBegun } from "../gameweeks/deadline";
import { offerOf } from "../mail/letterShape";
import { mailRefusals } from "../mail/mail";
import { leaguePositionsNow } from "../positions/playerLines";
import { callerEmail, refuse, teamsOf } from "../shared/leagueAccess";
import { clubsByCode } from "../football/clubs/players";
import { termsShown, tradedPlayer } from "./tradedPlayers";
import { managersAmong, namedReviewer, reviewUnder, screenReviewer } from "./tradeReviewers";
import { passedDeadlinesOf } from "../gameweeks/passedDeadlines";
import { deadlinePassedAsRecorded } from "./tradeClose";
import { offerCloses, tradeRulesOnceBegun } from "./tradeShut";

// A trade offer letter's offer, laid out as Mail's approved picture has it (docs/design/approved/mail,
// The open letter; #2970): both sides from the reader's, the note, when it closes and how it is
// reviewed, as the Trades screen shows the same offer (tradeScreen.ts).

const letterOffer = v.object({
  youGet: v.array(tradedPlayer),
  youGive: v.array(tradedPlayer),
  /** A pick trade's pick each way, as its letters name it; null for a players' trade. */
  pickYouGet: v.union(v.string(), v.null()),
  pickYouGive: v.union(v.string(), v.null()),
  note: v.union(v.string(), v.null()),
  /** When it closes unanswered, as Trades has it (tradeScreen.ts's `closes`). */
  closes: v.union(v.object({ gameweek: v.number(), at: v.union(v.number(), v.null()) }), v.null()),
  /** Who would review it once accepted; null when the league doesn't review trades. */
  reviewer: v.union(screenReviewer, v.null()),
  /** The offer is to the reader's team, so they are the one to accept it. */
  toYou: v.boolean(),
  /** The offer's league, where each name opens his card (spec/12, The player card). */
  leagueId: v.id("leagues"),
});
export type LetterOffer = Infer<typeof letterOffer>;

/** The offer the signed-in person's letter links to, while it is still open and they manage a team
 *  in it; null once it is answered, closed (a deadline passed, though the cron may not have cleared
 *  it yet) or in review, when the letter's own words stand. Its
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
    if (deadlinePassedAsRecorded(offer, await passedDeadlinesOf(ctx, offer.leagueId))) return null;
    const deadlines = await leagueDeadlines(ctx, offer.leagueId);
    const { deadline, review } = await tradeRulesOnceBegun(ctx, offer.leagueId, latestBegun(deadlines, offer.madeAt));
    const reviewWords = reviewUnder(review, league, managersAmong(teams, offer));
    const { gives, gets, picks } = await termsShown(ctx, offer, await leaguePositionsNow(ctx, offer.leagueId), clubsByCode(ctx));
    const toYou = mine._id === offer.toTeamId;
    return {
      youGet: toYou ? gives : gets,
      youGive: toYou ? gets : gives,
      pickYouGet: picks === null ? null : toYou ? picks.gives : picks.gets,
      pickYouGive: picks === null ? null : toYou ? picks.gets : picks.gives,
      note: offer.note ?? null,
      closes: offerCloses(deadlines, offer.madeAt, deadline),
      reviewer: reviewWords === null ? null : namedReviewer(league, reviewWords),
      toYou,
      leagueId: offer.leagueId,
    };
  },
});
