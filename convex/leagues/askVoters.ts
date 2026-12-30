import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fileLetter } from "../mail/letters";
import { askVoteLetter } from "../mail/letterWords";
import { takeAllOrThrow } from "../shared/cappedRead";
import { openLeagueOrNull, teamsOf } from "../shared/leagueAccess";
import { askLateTradeVoters, votersAmong } from "../trades/tradeReviewers";
import { MOST_TEAMS } from "./leagueLimits";

// Who votes on an ask to be commissioner and who has been asked for their vote (spec/01 S01.6,
// S01.8), apart from commissionerAsks.ts so Away mode and joining a team can ask a late voter
// without a value-import cycle through trades (tests/convex/importCycles.test.ts).

/** The league's asks still waiting, for the admin or a vote. */
export function waitingAsksIn(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return takeAllOrThrow(
    ctx.db.query("commissionerAsks").withIndex("by_leagueId_and_decision", (q) => q.eq("leagueId", leagueId).eq("decision", undefined)),
    MOST_TEAMS,
    `League ${leagueId} has more asks to be commissioner waiting than it can have managers`,
  );
}

export type RunningVote = Doc<"commissionerAsks"> & { vote: NonNullable<Doc<"commissionerAsks">["vote"]> };

/** The ask the league is voting on, if one is (S01.7: one at a time). */
export async function runningVoteIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<RunningVote | null> {
  const running = (await waitingAsksIn(ctx, leagueId)).find((each) => each.vote !== undefined);
  return running === undefined ? null : { ...running, vote: running.vote! };
}

/** The league has its commissioner, however it got one: every ask still waiting is refused, and a
 *  running vote ends with its timer, so no letter offers For or Against (S01.8, #4798). */
export async function endAsksIn(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  for (const each of await waitingAsksIn(ctx, leagueId)) {
    if (each.vote !== undefined) await ctx.scheduler.cancel(each.vote.scheduledId);
    await ctx.db.patch("commissionerAsks", each._id, { decision: "refused" });
  }
}

/** Who votes on `email`'s ask: the managers of the league's other teams still playing (S01.6). */
export async function votersOnAsk(ctx: QueryCtx, leagueId: Id<"leagues">, email: string): Promise<string[]> {
  const teams = await teamsOf(ctx, leagueId);
  const own = teams.find((team) => team.managerEmail === email);
  return own === undefined ? [] : votersAmong(teams, { fromTeamId: own._id, toTeamId: own._id });
}

/** Someone may have become a voter, by switching Away mode off or taking a team: each vote running,
 *  on a trade (#4449) or on an ask to be commissioner, asks them for theirs. */
export async function askLateVoters(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const league = await openLeagueOrNull(ctx, leagueId);
  if (league === null) return;
  await askLateTradeVoters(ctx, league);
  if (league.commissionerEmail === undefined) await askLateAskVoters(ctx, league);
}

/** The running vote on an ask to be commissioner needs a bigger majority with each new voter
 *  (S01.6): each not yet sent the letter asking for their vote is sent it, once (S01.8, #4353). A
 *  vote started before it kept whom it asked sends nobody more. */
async function askLateAskVoters(ctx: MutationCtx, league: Doc<"leagues">): Promise<void> {
  const leagueId = league._id;
  const running = await runningVoteIn(ctx, leagueId);
  const asked = running?.vote.asked;
  if (running === null || asked === undefined) return;
  const late = (await votersOnAsk(ctx, leagueId, running.email)).filter((email) => !asked.includes(email));
  if (late.length === 0) return;
  await ctx.db.patch("commissionerAsks", running._id, { vote: { ...running.vote, asked: [...asked, ...late] } });
  await fileLetter(ctx, league, "commissioner", late, askVoteLetter(running.email), { askVote: running._id });
}
