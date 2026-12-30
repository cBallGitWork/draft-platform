import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { managerOf, refuse, refusals, runnerOf, teamIn } from "../shared/leagueAccess";
import { recordEvent } from "../mail/letters";
import { closeOffersOfTeam } from "../trades/tradeClose";
import { passReviews } from "../trades/tradeReviewers";
import { withdrawClaimsOfTeam } from "../waivers/waiverClaims";
import { endAskOf } from "./commissionerAsks";
import { passSetUpRoleOn } from "./leagues";
import { cancelLiveInvites } from "../joining/liveInvites";
import { draftOf } from "../draft/draftRow";
import { rescheduleIfOnTheClock } from "../draft/draftClock";

// A team losing its manager (#24, spec/13, Leaving): removed or leaving, the team stays, vacated,
// and can be handed on (teams.ts). Each files an event for Mail (#26).

/** spec/13, Leaving: the admin, the commissioner or the co-commissioner removes a team's manager.
 *  They lose the league at once, and any live invite of theirs to it is cancelled (#133); the team
 *  stays, keeps its name, and can be handed on. `email` is the manager the person was asked about:
 *  refused once the team has another. A page opened before pages sent it leaves it out, and removes
 *  whoever runs the team. */
export const removeManager = mutation({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams"), email: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamId, email }) => {
    const { email: by } = await runnerOf(ctx, leagueId);
    const team = await teamIn(ctx, leagueId, teamId);
    if (team.managerEmail === undefined) refuse(refusals.noManager);
    if (email !== undefined && email !== team.managerEmail) refuse(refusals.otherManager);
    await vacateTeam(ctx, team, team.managerEmail, by, "managerRemoved");
    return null;
  },
});

/** spec/13, Leaving: a manager leaves, which works like a removal, their live invites included. */
export const leave = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, team } = await managerOf(ctx, leagueId);
    await leaveTeam(ctx, team, email);
    return null;
  },
});

/** Its manager, `email`, leaves the team and the league files it: `leave`, and deleting an account
 *  in each of his leagues (spec/25 S25.9). */
export async function leaveTeam(ctx: MutationCtx, team: Doc<"teams">, email: string): Promise<void> {
  await vacateTeam(ctx, team, email, email, "managerLeft");
}

/** The team loses its manager, `email`, by removal or leaving alike (spec/13, Leaving): a pick of
 *  its on the clock is made at once, their live invites to the league are cancelled (#133), and
 *  their ask to be its commissioner ends, so another manager can ask (S01.7). A co-commissioner's
 *  role ends too (S13.14), and a trade waiting on their review goes to whoever reviews it now.
 *  With no manager it is on the auto team (spec/09), so its open trade offers close (spec/08) and
 *  its pending waiver claims are withdrawn (#1464). `by` did it, filed as `kind`; then running a
 *  league with no commissioner, if it was theirs, passes on (S01.11, S01.12). */
async function vacateTeam(ctx: MutationCtx, team: Doc<"teams">, email: string, by: string, kind: "managerRemoved" | "managerLeft"): Promise<void> {
  await ctx.db.patch("teams", team._id, { managerEmail: undefined });
  await pickAtOnceIfOnTheClock(ctx, { ...team, managerEmail: undefined });
  await closeOffersOfTeam(ctx, team);
  await withdrawClaimsOfTeam(ctx, team);
  await cancelLiveInvites(ctx, team.leagueId, email);
  await endAskOf(ctx, team.leagueId, email);
  // Not getLeague, which refuses a league being deleted: a manager can still delete his account then.
  const league = await ctx.db.get("leagues", team.leagueId);
  if (email === league?.coCommissionerEmail) {
    await ctx.db.patch("leagues", league._id, { coCommissionerEmail: undefined });
    await passReviews(ctx, league._id);
  }
  await recordEvent(ctx, team.leagueId, by, { kind, email, teamId: team._id, teamName: team.name });
  if (league !== null && email === league.setUpBy) await passSetUpRoleOn(ctx, league, by, email);
}

/** spec/04, Auto-pick (S04.5): a team that has just lost its manager while its pick is on the clock is
 *  picked for at once, not at the clock's end, as nobody can pick for it (Craig, 8 Nov 2026:
 *  "Auto-pick at once"; #1334). */
async function pickAtOnceIfOnTheClock(ctx: MutationCtx, team: Doc<"teams">): Promise<void> {
  const draft = await draftOf(ctx, team.leagueId);
  if (draft !== null) await rescheduleIfOnTheClock(ctx, draft, team);
}
