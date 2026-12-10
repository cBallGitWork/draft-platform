import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { cancelClockJob } from "../draft/draftClock";
import { deleteLeagueBatches, type LeagueTable } from "../leagues/leagueDeletion";
import { refuseUnlessE2E } from "./e2eGate";

// Test mode's reset (spec/20 S20.26; #3074): on staging, a league goes back to before its draft, so
// its draft can be run again. Its squads, picks, lineups and results go; its managers and settings
// stay (Craig, #3074). So does what was said and sent in it (its events, letters, invites) and what
// its managers made before the draft (their queues, shortlists and scout reports).

/** The league's tables that go in a reset: the draft and everything that follows it. */
export const CLEARED_TABLES = [
  "drafts",
  "draftPicks",
  "squadPlayers",
  "waiverPlayers",
  "waiverClaims",
  "waiverOrders",
  "waiverStarts",
  "tradeOffers",
  "closedTradeOffers",
  "lineups",
  "savedPlans",
  "pointsOverrides",
  "teamOverrides",
  "playedFixtures",
  "finalScores",
  "liveScores",
  "awards",
  "recaps",
  "deadlineStars",
  "teamGameweekStats",
  "teamSeasonStats",
] as const satisfies readonly LeagueTable[];

/** Resets the league to before its draft: its draft's scheduled start and clock are cancelled, then
 *  its rows in CLEARED_TABLES go, a batch a run, a full batch handing on to another. */
export async function resetToBeforeDraft(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const draft = await ctx.db
    .query("drafts")
    .withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId))
    .unique();
  if (draft?.startJob !== undefined) await ctx.scheduler.cancel(draft.startJob);
  await cancelClockJob(ctx, draft?.clock);
  await clearRows(ctx, leagueId);
}

async function clearRows(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  if (await deleteLeagueBatches(ctx, leagueId, CLEARED_TABLES)) {
    await ctx.scheduler.runAfter(0, internal.e2e.resetDraft.carryOn, { leagueId });
  }
}

/** A reset's next batch, when one run's wasn't enough. */
export const carryOn = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    await clearRows(ctx, leagueId);
    return null;
  },
});
