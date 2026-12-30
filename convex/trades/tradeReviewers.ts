import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { latestBegun, type LeagueDeadlines } from "../gameweeks/deadline";
import { fileLetter } from "../mail/letters";
import { reviewLetter, type ReviewWords } from "../mail/tradeLetterWords";
import { tradeRulesOf } from "../rules/firstRules";
import type { LeagueRules, TradeRules } from "../rules/leagueRulesShape";
import type { tradeReviewer } from "../schema/trades";
import { isAdmin, teamsOf } from "../shared/leagueAccess";
import { leagueOffers } from "./tradeClose";
import { draftClosesFor, tradeRulesOnceBegun } from "./tradeShut";
import { isInTrade, leagueOf, managersOf, tradeWordsOf, type TradeTeams } from "./tradeWords";
import { onAutoTeam } from "../lineup/autoTeamSwitch";

// Who reviews an accepted trade (spec/08 Trades; #383): under a commissioner veto, the
// commissioner, or the co-commissioner when he is in it, or a league vote when there is none;
// under a vote, the managers of the other teams still playing. A veto follows the role, not the
// person: a change of commissioner or co-commissioner passes the trade on (#1472). Each read has a
// pure half, so a screen reads the rules and the teams once for all its offers.

/** The managers among the league's `teams` who vote on a trade: those of the other teams, but not
 *  one on the auto team. Pure. */
export function votersAmong(teams: readonly Doc<"teams">[], offer: TradeTeams): string[] {
  return teams.flatMap((team) =>
    isInTrade(offer, team._id) || onAutoTeam(team) || team.managerEmail === undefined ? [] : [team.managerEmail],
  );
}

/** The managers who vote on a trade, read from the league's teams. */
export async function votersOn(ctx: QueryCtx, offer: Doc<"tradeOffers">): Promise<string[]> {
  return votersAmong(await teamsOf(ctx, offer.leagueId), offer);
}

/** The managers of a trade's two teams, among the league's `teams`. Pure. */
export function managersAmong(teams: readonly Doc<"teams">[], offer: TradeTeams): string[] {
  return teams.flatMap((team) =>
    isInTrade(offer, team._id) && team.managerEmail !== undefined ? [team.managerEmail] : [],
  );
}

/** Who reviews the trade under the league's rules in force at `now`, or null for nobody
 *  (`reviewUnder`). */
export async function reviewerOf(ctx: QueryCtx, league: Doc<"leagues">, offer: Doc<"tradeOffers">, deadlines: LeagueDeadlines, now: number): Promise<ReviewWords | null> {
  const { review } = await tradeRulesOnceBegun(ctx, league._id, latestBegun(deadlines, now));
  return reviewUnder(review, league, review === "veto" ? await managersOf(ctx, offer) : []);
}

/** Who reviews a trade under the `review` rule, with `managersInIt` its two teams' managers, or null
 *  for nobody: the commissioner under a veto, the co-commissioner when he is in it, or a vote when
 *  there is none (or the co-commissioner is in it too). Pure. */
export function reviewUnder(review: TradeRules["review"], league: Doc<"leagues">, managersInIt: readonly string[]): ReviewWords | null {
  if (review !== "veto") return review === "vote" ? { kind: "vote" } : null;
  return reviewOf(vetoerAmong(league, managersInIt));
}

/** `rules` as a league with no commissioner saves them: a commissioner veto becomes a league vote,
 *  and stays one until a commissioner changes it (spec/01 S01.4). Pure. */
export function savedWithoutCommissioner(league: Pick<Doc<"leagues">, "commissionerEmail">, rules: LeagueRules): LeagueRules {
  const trades = tradeRulesOf(rules);
  if (league.commissionerEmail !== undefined || trades.review !== "veto") return rules;
  return { ...rules, trades: { ...trades, review: "vote" } };
}

/** Under a veto, the review its vetoer gives: he blocks it, or with nobody who may, a vote. */
function reviewOf(by: string | undefined): ReviewWords {
  return by === undefined ? { kind: "vote" } : { kind: "veto", by };
}

/** Who reviews a trade, as a screen names them: the commissioner or the co-commissioner by veto, or
 *  a league vote. */
export const screenReviewer = v.union(v.literal("commissioner"), v.literal("coCommissioner"), v.literal("vote"));
export type Reviewer = Infer<typeof screenReviewer>;

/** Who reviews under `review`, as the screen names them. Pure. */
export function namedReviewer(league: Doc<"leagues">, review: ReviewWords): Reviewer {
  if (review.kind === "vote") return "vote";
  return review.by === league.commissionerEmail ? "commissioner" : "coCommissioner";
}

/** A trade in review, with who reviews it: its players and picks are held until it finishes. */
export type InReview = { offer: Doc<"tradeOffers">; reviewer: Reviewer };

/** The trades in review among `offers`, each with who reviews it, so the New offer tab says by whom
 *  a player or pick is held (Craig, 18 Nov 2026, #2654). Pure. */
export function inReviewAmong(league: Doc<"leagues">, offers: readonly Doc<"tradeOffers">[]): InReview[] {
  return offers.flatMap((offer) => (offer.review === undefined ? [] : [{ offer, reviewer: namedReviewer(league, offer.review.reviewer) }]));
}

/** The review as the offer keeps it: a vote starts with nobody against, and with `reviewers` its
 *  voters asked. */
export function storedReviewer(review: ReviewWords, reviewers: string[]): Infer<typeof tradeReviewer> {
  return review.kind === "veto" ? review : { kind: "vote", against: [], asked: reviewers };
}

/** Who gets the review letter: the vetoer, or under a vote the managers who may vote. */
export async function reviewersOf(ctx: QueryCtx, offer: Doc<"tradeOffers">, review: ReviewWords): Promise<string[]> {
  return review.kind === "veto" ? [review.by] : await votersOn(ctx, offer);
}

/** Under a veto, who blocks the trade now: the commissioner, or the co-commissioner when he is in
 *  it; undefined when neither may. */
function vetoerAmong(league: Doc<"leagues">, managersInIt: readonly string[]): string | undefined {
  return [league.commissionerEmail, league.coCommissionerEmail].find((email) => email !== undefined && !managersInIt.includes(email));
}

/** Whether `email` may block a trade `reviewer` reviews: its vetoer, or the admin (S08.28); nobody
 *  under a vote. Pure. */
export const mayBlock = (reviewer: Infer<typeof tradeReviewer>, email: string) => reviewer.kind === "veto" && (reviewer.by === email || isAdmin(email));

/** Whether `email` can still vote on a trade `reviewer` reviews: under a vote, he is among its
 *  `voters` and hasn't voted Against, so it waits on him in Needs you and on Home (S08.47). Pure. */
export const mayVoteYet = (reviewer: Infer<typeof tradeReviewer>, voters: readonly string[], email: string) =>
  reviewer.kind === "vote" && voters.includes(email) && !reviewer.against.includes(email);

/** After the commissioner or co-commissioner changes, each trade in review under a veto goes to
 *  whoever holds the role now (#1472; Craig, 11 Nov 2026): he gets the review letter and may Block
 *  it, the one who left may not, and the 24 hours don't restart. With nobody left who may block
 *  it, it goes to a league vote, as a trade the commissioner is in does with no co-commissioner. */
export async function passReviews(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const league = await leagueOf(ctx, leagueId);
  for (const offer of await leagueOffers(ctx, leagueId)) {
    const { review } = offer;
    if (review?.reviewer.kind !== "veto") continue;
    const by = vetoerAmong(league, await managersOf(ctx, offer));
    if (by === review.reviewer.by) continue;
    const now = reviewOf(by);
    const reviewers = await reviewersOf(ctx, offer, now);
    await ctx.db.patch("tradeOffers", offer._id, { review: { ...review, reviewer: storedReviewer(now, reviewers) } });
    await fileReviewLetter(ctx, league, offer, now, review.endsAt, reviewers);
  }
}

/** The letter asking `reviewers` to review the trade by `endsAt`, linking to it. */
async function fileReviewLetter(ctx: MutationCtx, league: Doc<"leagues">, offer: Doc<"tradeOffers">, review: ReviewWords, endsAt: number, reviewers: string[]) {
  const words = await tradeWordsOf(ctx, offer);
  const draft = await draftClosesFor(ctx, offer);
  await fileLetter(ctx, league, "trade", reviewers, (tell) => reviewLetter(words, review, endsAt, draft, tell), { link: { offer: offer._id } });
}

/** Someone may have become a voter on a trade under a league vote, by switching Away mode off or
 *  taking a team, which raises the majority that blocks it: each such voter not yet sent its vote
 *  letter is sent it, once, with the time left (spec/08 Trades; #4449). A vote started before it
 *  kept whom it asked sends nobody more. */
export async function askLateTradeVoters(ctx: MutationCtx, league: Doc<"leagues">): Promise<void> {
  for (const offer of await leagueOffers(ctx, league._id)) {
    const { review } = offer;
    const reviewer = review?.reviewer;
    if (review === undefined || reviewer?.kind !== "vote" || reviewer.asked === undefined) continue;
    const { asked } = reviewer;
    const late = (await votersOn(ctx, offer)).filter((email) => !asked.includes(email));
    if (late.length === 0) continue;
    await ctx.db.patch("tradeOffers", offer._id, { review: { ...review, reviewer: { ...reviewer, asked: [...asked, ...late] } } });
    await fileReviewLetter(ctx, league, offer, { kind: "vote" }, review.endsAt, late);
  }
}
