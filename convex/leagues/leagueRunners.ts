import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { nameOf } from "../shared/displayNames";
import { runnerOf, teamsOf } from "../shared/leagueAccess";

// Who runs a league and its managers in the order they joined (spec/01, spec/13): the order the
// role passes on in (leagues.ts) and the League tab's read (#1975).

/** The events that put a manager on a team (teams.ts's putOnTeam): the latest of them on a team is
 *  its manager's joining. */
const JOINING_KINDS = ["managerAdded", "joinedByInvite", "joinRequestApproved"] as const;

/** The league's managed teams with their managers, in the order the managers joined: by when they
 *  took the team they run now, then by team number. A team with no joining event is its first
 *  manager's since it was made, so it counts from then. */
async function inJoinOrder(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<{ email: string; team: Doc<"teams"> }[]> {
  const managed = (await teamsOf(ctx, leagueId)).flatMap((team) =>
    team.managerEmail === undefined ? [] : [{ email: team.managerEmail, team }],
  );
  const joined = await Promise.all(
    managed.map(async (manager) => {
      const joinings = await Promise.all(
        JOINING_KINDS.map((kind) =>
          ctx.db
            .query("leagueEvents")
            .withIndex("by_teamId_and_kind_and_at", (q) => q.eq("event.teamId", manager.team._id).eq("event.kind", kind))
            .order("desc")
            .first(),
        ),
      );
      return { ...manager, at: Math.max(manager.team._creationTime, ...joinings.map((joining) => joining?.at ?? 0)) };
    }),
  );
  joined.sort((a, b) => a.at - b.at || a.team.number - b.team.number);
  return joined.map(({ email, team }) => ({ email, team }));
}

/** The manager other than `besides` who joined the league first (`inJoinOrder`), or null when
 *  there is none. */
export async function firstToHaveJoined(ctx: QueryCtx, leagueId: Id<"leagues">, besides: string): Promise<string | null> {
  return (await inJoinOrder(ctx, leagueId)).find(({ email }) => email !== besides)?.email ?? null;
}

const person = v.union(v.object({ email: v.string(), name: v.string() }), v.null());

/** `email` with their display name, or null for no one. */
async function personOf(ctx: QueryCtx, email: string | undefined) {
  return email === undefined ? null : { email, name: await nameOf(ctx, email) };
}

/** For the League tab (#1975), to whoever runs the league alone: its commissioner, co-commissioner
 *  and, in a league with no commissioner, whoever runs it until its draft (`setUpBy`, spec/01
 *  S01.11 to S01.13), each by display name, and its managers with their teams in the order they
 *  joined, which Hand it on lists after the co-commissioner. It reads one league: MOST_TEAMS teams. */
export const runners = query({
  args: { leagueId: v.id("leagues") },
  returns: v.object({
    commissioner: person,
    coCommissioner: person,
    setUpBy: person,
    managers: v.array(v.object({ email: v.string(), name: v.string(), teamId: v.id("teams"), teamName: v.string() })),
  }),
  handler: async (ctx, { leagueId }) => {
    const { league } = await runnerOf(ctx, leagueId);
    const managers = await Promise.all(
      (await inJoinOrder(ctx, leagueId)).map(async ({ email, team }) => ({
        email,
        name: await nameOf(ctx, email),
        teamId: team._id,
        teamName: team.name,
      })),
    );
    return {
      commissioner: await personOf(ctx, league.commissionerEmail),
      coCommissioner: await personOf(ctx, league.coCommissionerEmail),
      setUpBy: await personOf(ctx, league.setUpBy),
      managers,
    };
  },
});
