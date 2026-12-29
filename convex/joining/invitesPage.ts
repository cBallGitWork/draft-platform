import { ConvexError, v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { linkOf } from "./inviteLink";
import { runnerOf, teamsOf } from "../shared/leagueAccess";
import { delivery } from "../schema";
import { nameOf } from "../shared/displayNames";
import { takeShown } from "../shared/cappedRead";
import { INVITE_LIFETIME_MS, ROWS_SHOWN } from "./joiningShared";
import { draftHasStarted } from "../draft/draftRow";
import { hasRoomForNewTeam } from "../leagues/teams";

// The page where a league's runners invite people and answer join requests (#73, spec/13
// Joining). No wall clock here: the screen tells an expired invite by its `expiresAt`.

const invitesPageData = v.union(
  v.null(),
  v.object({
    leagueId: v.id("leagues"),
    leagueName: v.string(),
    /** Each team and its manager, null while it is vacated: an invite or an approval can name a
     *  vacated team. */
    teams: v.array(v.object({ teamId: v.id("teams"), name: v.string(), managerEmail: v.union(v.string(), v.null()) })),
    /** The most teams the league takes. */
    maxTeams: v.number(),
    /** Whether a new team can be made (hasRoomForNewTeam), so only a vacated team is offered
     *  once the league is full or its draft has started. */
    hasRoom: v.boolean(),
    /** The live invite link's token, or null while it has none. */
    linkToken: v.union(v.string(), v.null()),
    /** Every invite not cancelled. */
    invites: v.array(
      v.object({
        inviteId: v.id("invites"),
        email: v.string(),
        /** The vacated team it names, or null for a new team. */
        teamName: v.union(v.string(), v.null()),
        delivery,
        /** When it was last asked to go, by a send or a resend, or went. */
        sentAt: v.number(),
        expiresAt: v.number(),
        /** The team they joined on signing in, or why they couldn't, once they did. */
        joinedTeamName: v.union(v.string(), v.null()),
        couldNotJoin: v.union(v.string(), v.null()),
        /** Why its email, held for tomorrow, never went, which ended it (#4351). */
        heldBack: v.union(v.string(), v.null()),
      }),
    ),
    /** Whether more live invites exist than `invites` holds (ROWS_SHOWN). */
    invitesCut: v.boolean(),
    /** The join requests waiting for an answer, the newest ROWS_SHOWN, each with the person's
     *  display name (spec/25 S25.2). */
    requests: v.array(v.object({ requestId: v.id("joinRequests"), name: v.string(), email: v.string(), askedAt: v.number() })),
    /** Whether more waiting requests exist than `requests` holds. */
    requestsCut: v.boolean(),
  }),
);
export type InvitesPageData = NonNullable<Infer<typeof invitesPageData>>;

/** The league's join requests waiting for an answer, the newest ROWS_SHOWN, and whether more wait:
 *  the page's, and the count on Home's Run the league. */
export const requestsWaiting = (ctx: QueryCtx, leagueId: Id<"leagues">) =>
  takeShown(
    ctx.db
      .query("joinRequests")
      .withIndex("by_leagueId_and_decision", (q) => q.eq("leagueId", leagueId).eq("decision", undefined))
      .order("desc"),
    ROWS_SHOWN,
  );

/** The page's data, or null when the league doesn't exist or the caller doesn't run it. */
export const page = query({
  args: { leagueId: v.string() },
  returns: invitesPageData,
  handler: async (ctx, args) => {
    const leagueId = ctx.db.normalizeId("leagues", args.leagueId);
    if (leagueId === null) return null;
    let league;
    try {
      ({ league } = await runnerOf(ctx, leagueId));
    } catch (error) {
      // A refusal (signed out, no such league, not a runner) is what null means here.
      if (error instanceof ConvexError) return null;
      throw error;
    }

    const teams = await teamsOf(ctx, leagueId);
    const teamName = new Map(teams.map((team) => [team._id, team.name]));
    const { rows: invites, more: invitesCut } = await takeShown(
      ctx.db
        .query("invites")
        .withIndex("by_leagueId_and_cancelledAt", (q) => q.eq("leagueId", leagueId).eq("cancelledAt", undefined))
        .order("desc"),
      ROWS_SHOWN,
    );
    const { rows: requests, more: requestsCut } = await requestsWaiting(ctx, leagueId);

    return {
      leagueId,
      leagueName: league.name,
      teams: teams.map((team) => ({ teamId: team._id, name: team.name, managerEmail: team.managerEmail ?? null })),
      maxTeams: league.maxTeams,
      hasRoom: hasRoomForNewTeam(teams, league, await draftHasStarted(ctx, leagueId)),
      linkToken: (await linkOf(ctx, leagueId))?.token ?? null,
      invites: invites.map((invite) => ({
        inviteId: invite._id,
        email: invite.email,
        teamName: invite.teamId === undefined ? null : (teamName.get(invite.teamId) ?? null),
        delivery: invite.delivery,
        sentAt: invite.expiresAt - INVITE_LIFETIME_MS,
        expiresAt: invite.expiresAt,
        joinedTeamName: invite.joined?.teamName ?? null,
        couldNotJoin: invite.couldNotJoin ?? null,
        heldBack: invite.heldBack ?? null,
      })),
      invitesCut,
      requests: await Promise.all(
        requests.map(async ({ _id, _creationTime, email }) => ({ requestId: _id, name: await nameOf(ctx, email), email, askedAt: _creationTime })),
      ),
      requestsCut,
    };
  },
});
