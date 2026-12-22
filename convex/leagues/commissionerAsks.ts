import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { fileLetter } from "../mail/letters";
import { askVotedDownLetter, askVoteLetter } from "../mail/letterWords";
import { LEAGUES_READ_MOST, takeAllOrThrow, takeShown } from "../shared/cappedRead";
import { adminOf, getLeague, managerOf, refuse, teamOf, teamsOf } from "../shared/leagueAccess";
import { REVIEW_MS } from "../trades/tradeLimits";
import { mostAgainst } from "../trades/tradeReview";
import { votersAmong } from "../trades/tradeReviewers";
import { MOST_TEAMS } from "./leagueLimits";
import { handOver } from "./leagues";

// Asking to be commissioner (spec/01 S01.3, S01.6-S01.9): in a league with no commissioner, any
// manager may ask at any time, mid-draft included, from the commissioner's letters (S01.2). The
// ask starts a vote of the other managers still playing, counted as a trade vote's voters are
// (`votersAmong`), for 24 hours (a trade vote's REVIEW_MS); the asker is commissioner the moment
// most of them vote for. One vote runs at a time in a league. Asks made before the vote wait for
// the admin to approve or refuse (`approve`, `refuseAsk`). A manager has at most one ask waiting in
// a league.

/** Why an ask was refused, as the person who asked is told it. */
export const commissionerAskRefusals = {
  hasCommissioner: "This league already has a commissioner.",
  noAsk: "There's no such ask to be commissioner.",
  decided: "That ask has already been approved or refused.",
  leftLeague: "They no longer run a team in this league.",
  voteRunning: "A commissioner vote is already on. You can ask once it ends.",
  noVote: "There's no commissioner vote on.",
  notYourVote: "Only the other managers still playing can vote.",
} as const;

/** The manager's ask waiting in this league, if any. */
function waitingAskOf(ctx: QueryCtx, leagueId: Id<"leagues">, email: string) {
  return ctx.db
    .query("commissionerAsks")
    .withIndex("by_leagueId_and_email_and_decision", (q) => q.eq("leagueId", leagueId).eq("email", email).eq("decision", undefined))
    .first();
}

/** The league's asks still waiting, for the admin or a vote. */
function waitingAsksIn(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return takeAllOrThrow(
    ctx.db.query("commissionerAsks").withIndex("by_leagueId_and_decision", (q) => q.eq("leagueId", leagueId).eq("decision", undefined)),
    MOST_TEAMS,
    `League ${leagueId} has more asks to be commissioner waiting than it can have managers`,
  );
}

type RunningVote = Doc<"commissionerAsks"> & { vote: NonNullable<Doc<"commissionerAsks">["vote"]> };

/** The ask the league is voting on, if one is (S01.7: one at a time). */
async function runningVoteIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<RunningVote | null> {
  const running = (await waitingAsksIn(ctx, leagueId)).find((each) => each.vote !== undefined);
  return running === undefined ? null : { ...running, vote: running.vote! };
}

/** Who votes on `email`'s ask: the managers of the league's other teams still playing (S01.6). */
async function votersOnAsk(ctx: QueryCtx, leagueId: Id<"leagues">, email: string): Promise<string[]> {
  const teams = await teamsOf(ctx, leagueId);
  const own = teams.find((team) => team.managerEmail === email);
  return own === undefined ? [] : votersAmong(teams, { fromTeamId: own._id, toTeamId: own._id });
}

export const askStandingShape = v.object({
  /** Whether their own ask waits, for the admin or a vote. */
  asked: v.boolean(),
  /** Whether the league is voting on another manager's ask, so they can't ask now (S01.7). */
  voteRunning: v.boolean(),
});
export type AskStanding = Infer<typeof askStandingShape>;

/** Where `email` stands on asking to be the league's commissioner: null when they can't, as the
 *  league has one or they manage no team in it; otherwise whether their ask waits, or another's
 *  vote runs (Mail's button). */
export async function askStanding(ctx: QueryCtx, league: Doc<"leagues">, email: string): Promise<AskStanding | null> {
  if (league.commissionerEmail !== undefined || !(await teamOf(ctx, league._id, email))) return null;
  const running = await runningVoteIn(ctx, league._id);
  return { asked: (await waitingAskOf(ctx, league._id, email)) !== null, voteRunning: running !== null && running.email !== email };
}

/** `email` is the league's commissioner, voted in: any other ask still waiting is refused, and the
 *  whole league gets the usual letter (S01.9). */
async function votedIn(ctx: MutationCtx, league: Doc<"leagues">, email: string): Promise<void> {
  await refuseTheRest(ctx, league._id);
  await handOver(ctx, league, email, { kind: "commissionerNamed", email, replaced: null, byVote: true });
}

/** Asks to be the league's commissioner, which starts a 24-hour vote of the other managers still
 *  playing; with one of them or none, the asker is commissioner at once (S01.6). Asking again while one
 *  waits changes nothing; asking while another manager's vote runs is refused (S01.7). */
export const ask = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, league } = await managerOf(ctx, leagueId);
    if (league.commissionerEmail !== undefined) refuse(commissionerAskRefusals.hasCommissioner);
    if (await waitingAskOf(ctx, leagueId, email)) return null;
    if (await runningVoteIn(ctx, leagueId)) refuse(commissionerAskRefusals.voteRunning);
    // One other manager at most, as in a two-team league: it passes at once (S01.6). Whether a
    // bigger league with one other manager does the same is Craig's call (#3284).
    const voters = await votersOnAsk(ctx, leagueId, email);
    if (voters.length <= 1) {
      await votedIn(ctx, league, email);
      return null;
    }
    const askId = await ctx.db.insert("commissionerAsks", { leagueId, email });
    const endsAt = Date.now() + REVIEW_MS;
    const scheduledId = await ctx.scheduler.runAt(endsAt, internal.leagues.commissionerAsks.finishVote, { askId });
    await ctx.db.patch("commissionerAsks", askId, { vote: { endsAt, scheduledId, for: [], against: [] } });
    await fileLetter(ctx, league, "commissioner", voters, askVoteLetter(email), undefined, undefined, { askVote: askId });
    return null;
  },
});

/** Whether most of the managers who may vote on the ask now voted for it (S01.6: 5 of 9), counted
 *  as a trade vote counts its Against votes. */
const mostFor = (voters: readonly string[], vote: RunningVote["vote"]) => mostAgainst(voters, vote.for);

const voteChoice = v.union(v.literal("for"), v.literal("against"));

/** A manager of another team still playing votes for or against the ask the league is voting on,
 *  or changes their vote. The moment most of them are for, the asker is commissioner (S01.6). */
export const vote = mutation({
  args: { leagueId: v.id("leagues"), choice: voteChoice },
  returns: v.null(),
  handler: async (ctx, { leagueId, choice }) => {
    const { email, league } = await managerOf(ctx, leagueId);
    if (league.commissionerEmail !== undefined) refuse(commissionerAskRefusals.hasCommissioner);
    const running = (await runningVoteIn(ctx, leagueId)) ?? refuse(commissionerAskRefusals.noVote);
    const voters = await votersOnAsk(ctx, leagueId, running.email);
    if (!voters.includes(email)) refuse(commissionerAskRefusals.notYourVote);
    const others = (emails: string[]) => emails.filter((each) => each !== email);
    const cast = { ...running.vote, for: others(running.vote.for), against: others(running.vote.against) };
    cast[choice].push(email);
    await ctx.db.patch("commissionerAsks", running._id, { vote: cast });
    if (!mostFor(voters, cast)) return null;
    await ctx.scheduler.cancel(cast.scheduledId);
    await ctx.db.patch("commissionerAsks", running._id, { decision: "approved" });
    await votedIn(ctx, league, running.email);
    return null;
  },
});

/** How `email` voted on the running vote: only their own vote, never how it stands (S01.8). */
const voteOf = (vote: RunningVote["vote"], email: string) => (vote.for.includes(email) ? "for" : vote.against.includes(email) ? "against" : null);

/** How the caller voted on the ask the league is voting on: only their own vote, never how it
 *  stands, until the result (S01.8); null if they haven't voted or no vote runs. */
export const myVote = query({
  args: { leagueId: v.id("leagues") },
  returns: v.union(v.null(), voteChoice),
  handler: async (ctx, { leagueId }) => {
    const { email } = await managerOf(ctx, leagueId);
    const running = await runningVoteIn(ctx, leagueId);
    return running === null ? null : voteOf(running.vote, email);
  },
});

export const askVoteShape = v.object({ leagueId: v.id("leagues"), mine: v.union(v.null(), voteChoice) });
export type AskVote = Infer<typeof askVoteShape>;

/** Where `email` stands on the vote on `askId` a letter asks them for (S01.8): their league and
 *  their own vote while it runs and they may vote, never the count; null once it has ended. */
export async function askVoteStanding(ctx: QueryCtx, askId: Id<"commissionerAsks">, email: string): Promise<AskVote | null> {
  const ask = await ctx.db.get("commissionerAsks", askId);
  if (ask === null || ask.decision !== undefined || ask.vote === undefined) return null;
  if (!(await votersOnAsk(ctx, ask.leagueId, ask.email)).includes(email)) return null;
  return { leagueId: ask.leagueId, mine: voteOf(ask.vote, email) };
}

/** The vote's 24 hours are up: short of a majority for, the ask fails and only the asker is told,
 *  free to ask again at once (S01.9). An ask already decided, or a league since deleted, leaves
 *  nothing to do; one whose league found a commissioner or whose asker left ends quietly. */
export const finishVote = internalMutation({
  args: { askId: v.id("commissionerAsks") },
  returns: v.null(),
  handler: async (ctx, { askId }) => {
    const ask = await ctx.db.get("commissionerAsks", askId);
    if (ask === null || ask.decision !== undefined || ask.vote === undefined) return null;
    const league = await ctx.db.get("leagues", ask.leagueId);
    const open = league !== null && league.commissionerEmail === undefined && (await teamOf(ctx, league._id, ask.email)) !== undefined;
    if (open && mostFor(await votersOnAsk(ctx, league._id, ask.email), ask.vote)) {
      await ctx.db.patch("commissionerAsks", askId, { decision: "approved" });
      await votedIn(ctx, league, ask.email);
      return null;
    }
    await ctx.db.patch("commissionerAsks", askId, { decision: "refused" });
    if (open) await fileLetter(ctx, league, "league", [ask.email], askVotedDownLetter);
    return null;
  },
});

/** The running vote stops its clock as its league is deleted, as a trade's review does
 *  (trades/reviewPause.ts): nobody can vote while the league is frozen, so its timer is cancelled. */
export async function pauseAskVote(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const running = await runningVoteIn(ctx, leagueId);
  if (running !== null) await ctx.scheduler.cancel(running.vote.scheduledId);
}

/** The running vote picks up after an undo with the time it had left: its end moves on by
 *  `frozenMs`, how long the league was frozen. */
export async function resumeAskVote(ctx: MutationCtx, leagueId: Id<"leagues">, frozenMs: number): Promise<void> {
  const running = await runningVoteIn(ctx, leagueId);
  if (running === null) return;
  const endsAt = running.vote.endsAt + frozenMs;
  const scheduledId = await ctx.scheduler.runAt(endsAt, internal.leagues.commissionerAsks.finishVote, { askId: running._id });
  await ctx.db.patch("commissionerAsks", running._id, { vote: { ...running.vote, endsAt, scheduledId } });
}

/** `email` no longer runs a team in the league, so their waiting ask ends, its vote with it: nobody
 *  could vote on it, and it would keep others from asking (S01.7). They are told nothing. */
export async function endAskOf(ctx: MutationCtx, leagueId: Id<"leagues">, email: string): Promise<void> {
  const ask = await waitingAskOf(ctx, leagueId, email);
  if (ask === null) return;
  if (ask.vote !== undefined) await ctx.scheduler.cancel(ask.vote.scheduledId);
  await ctx.db.patch("commissionerAsks", ask._id, { decision: "refused" });
}

const waitingAsk = v.object({ askId: v.id("commissionerAsks"), leagueName: v.string(), email: v.string() });
export type WaitingAsk = Infer<typeof waitingAsk>;

/** The asks waiting for the admin, oldest first, and whether more wait than are shown. */
export const waiting = query({
  args: {},
  returns: v.object({ asks: v.array(waitingAsk), more: v.boolean() }),
  handler: async (ctx) => {
    await adminOf(ctx);
    const { rows, more } = await takeShown(
      ctx.db.query("commissionerAsks").withIndex("by_decision", (q) => q.eq("decision", undefined)),
      LEAGUES_READ_MOST,
    );
    const asks = await Promise.all(
      rows.map(async (row) => {
        const league = await ctx.db.get("leagues", row.leagueId);
        return league && { askId: row._id, leagueName: league.name, email: row.email };
      }),
    );
    return { asks: asks.filter((each) => each !== null), more };
  },
});

/** The ask and its league, if it waits, the league isn't being deleted and the caller is the admin. */
async function waitingAskToDecide(ctx: QueryCtx, askId: Id<"commissionerAsks">) {
  const by = await adminOf(ctx);
  const ask = (await ctx.db.get("commissionerAsks", askId)) ?? refuse(commissionerAskRefusals.noAsk);
  const league = await getLeague(ctx, ask.leagueId);
  if (ask.decision !== undefined) refuse(commissionerAskRefusals.decided);
  return { by, ask, league };
}

/** The other asks waiting in the league, refused once one is approved: the league has its commissioner. */
async function refuseTheRest(ctx: MutationCtx, leagueId: Id<"leagues">) {
  for (const each of await waitingAsksIn(ctx, leagueId)) await ctx.db.patch("commissionerAsks", each._id, { decision: "refused" });
}

/** Approves the ask: the manager is the league's commissioner at once, with every power (S01.3). */
export const approve = mutation({
  args: { askId: v.id("commissionerAsks") },
  returns: v.null(),
  handler: async (ctx, { askId }) => {
    const { by, ask, league } = await waitingAskToDecide(ctx, askId);
    if (league.commissionerEmail !== undefined) refuse(commissionerAskRefusals.hasCommissioner);
    if (!(await teamOf(ctx, league._id, ask.email))) refuse(commissionerAskRefusals.leftLeague);
    await ctx.db.patch("commissionerAsks", askId, { decision: "approved" });
    await refuseTheRest(ctx, league._id);
    await handOver(ctx, league, by, { kind: "commissionerNamed", email: ask.email, replaced: null });
    return null;
  },
});

/** Refuses the ask. The manager may ask again. */
export const refuseAsk = mutation({
  args: { askId: v.id("commissionerAsks") },
  returns: v.null(),
  handler: async (ctx, { askId }) => {
    await waitingAskToDecide(ctx, askId);
    await ctx.db.patch("commissionerAsks", askId, { decision: "refused" });
    return null;
  },
});
