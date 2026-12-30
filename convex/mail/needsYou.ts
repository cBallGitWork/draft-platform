import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { lineupNeedsYou, type DeadlineNow } from "./deadlineLetter";
import { offerOf } from "./letterShape";
import { teamOf, teamsOf } from "../shared/leagueAccess";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { passedDeadlinesOf } from "../gameweeks/passedDeadlines";
import { deadlinePassedAsRecorded } from "../trades/tradeClose";
import { mayVoteYet, votersAmong } from "../trades/tradeReviewers";

/** Which of `rows`, someone's letters newest first, wait on them (S16.3; Craig, 14 Nov 2026, on
 *  #1030: a letter leaves Needs you once nothing waits on him, and stays in All): the newest letter
 *  about an offer still open to their team, never one a deadline has passed since it was made though
 *  the cron hasn't cleared it yet (#4197), or about a trade in review under their veto or one they
 *  can still vote on (S08.47); each
 *  of `deadlines` whose lineup needs something before the deadline (S16.9); and the newest asking
 *  them to pick their team's colours in a league, until they save them (S12.33). */
export async function waitingOn(
  ctx: QueryCtx,
  email: string,
  rows: readonly Doc<"letters">[],
  deadlines: ReadonlyMap<Id<"letters">, DeadlineNow>,
): Promise<Set<Id<"letters">>> {
  const waiting = new Set([...deadlines].flatMap(([letterId, { locked, standing }]) => (!locked && lineupNeedsYou(standing) ? [letterId] : [])));
  const seen = new Set<Id<"tradeOffers">>();
  const coloursAsked = new Set<Id<"leagues">>();
  // Each league's passed deadlines, read once however many of its offers are listed.
  const passed = new Map<Id<"leagues">, LeagueDeadlines>();
  const passedIn = async (leagueId: Id<"leagues">) => {
    if (!passed.has(leagueId)) passed.set(leagueId, await passedDeadlinesOf(ctx, leagueId));
    return passed.get(leagueId)!;
  };
  // And each league's teams, for who votes on its trades.
  const teams = new Map<Id<"leagues">, Doc<"teams">[]>();
  const teamsIn = async (leagueId: Id<"leagues">) => {
    if (!teams.has(leagueId)) teams.set(leagueId, await teamsOf(ctx, leagueId));
    return teams.get(leagueId)!;
  };
  for (const row of rows) {
    if (row.kind === "colours" && row.leagueId !== undefined && !coloursAsked.has(row.leagueId)) {
      coloursAsked.add(row.leagueId);
      const team = await teamOf(ctx, row.leagueId, email);
      if (team !== undefined && team.coloursChosen !== true) waiting.add(row._id);
      continue;
    }
    const offerId = offerOf(row.link);
    if (offerId === undefined || seen.has(offerId)) continue;
    seen.add(offerId);
    const offer = await ctx.db.get("tradeOffers", offerId);
    if (offer === null) continue;
    const reviewer = offer.review?.reviewer;
    const waits =
      reviewer === undefined
        ? (await ctx.db.get("teams", offer.toTeamId))?.managerEmail === email && !deadlinePassedAsRecorded(offer, await passedIn(offer.leagueId))
        : reviewer.kind === "veto"
          ? reviewer.by === email
          : mayVoteYet(reviewer, votersAmong(await teamsIn(offer.leagueId), offer), email);
    if (waits) waiting.add(row._id);
  }
  return waiting;
}

/** The newest letter asking `email` to pick their team's colours in `leagueId`, looked up by
 *  itself while they haven't saved them and `rows` doesn't hold one, so it stays in Needs you
 *  however many letters came after it (S12.33); otherwise null. */
export async function coloursLetterPast(
  ctx: QueryCtx,
  email: string,
  leagueId: Id<"leagues">,
  rows: readonly Doc<"letters">[],
): Promise<Doc<"letters"> | null> {
  if (rows.some((row) => row.kind === "colours" && row.leagueId === leagueId)) return null;
  const team = await teamOf(ctx, leagueId, email);
  if (team === undefined || team.coloursChosen === true) return null;
  return await ctx.db
    .query("letters")
    .withIndex("by_to_and_leagueId_and_kind_and_at", (q) => q.eq("to", email).eq("leagueId", leagueId).eq("kind", "colours"))
    .order("desc")
    .first();
}
