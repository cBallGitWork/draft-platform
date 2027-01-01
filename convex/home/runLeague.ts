import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { draftHasStarted, draftIsOver, draftOf } from "../draft/draftRow";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import type { HeldDraftReport } from "./draftReportLine";
import { requestsWaiting } from "../joining/invitesPage";
import { rowInForce } from "../lineup/lineupRows";
import { callerEmail, getLeague, powersIn, refusals, teamOf, teamsOf } from "../shared/leagueAccess";
import { refuse } from "../shared/refuse";
import { anyoneHeld } from "../squads/squadPlace";
import { tradesToReview } from "../trades/reviewScreen";

// League home's Run the league (spec/12 S12.17; docs/design/approved/home/1440-commissioner.png):
// what needs whoever runs the league now, for them alone, checked here; in a league with no
// commissioner, for every manager in it (spec/01 S01.2).
//
// Bounded: a read takes the league's teams (20 at most) and each one's line-up row in force, up to
// joiningShared.ts's ROWS_SHOWN join requests and one more, and the league's open offers (tradeClose.ts's cap), so
// about 50 rows in a usual league of 10. Only a league's few runners ask it (every manager, with no commissioner), on Home: 80 teams in
// 6 leagues is about 300 rows for one look each, read again only when one of them changes.

export const runLeagueJobs = v.object({
  /** The join requests waiting for an answer, as many as Invites lists, and whether more wait. */
  joinRequests: v.number(),
  joinRequestsCut: v.boolean(),
  /** How many teams have no line-up in the gameweek: never whose (S12.17). 0 with no gameweek, or
   *  while the draft is to come, when no team has a squad to pick from. */
  noLineup: v.number(),
  /** Whether the draft has yet to start with no order set for it. */
  draftOrderNotSet: v.boolean(),
  /** The trades in review the reader may block, or can still vote on (S08.47). */
  tradesToReview: v.number(),
  /** The teams nobody manages, by name, in the order they were made. */
  noManager: v.array(v.string()),
});
export type RunLeagueJobs = Infer<typeof runLeagueJobs>;

/** Whether the league's draft is still to come or under way. A league with no draft row whose
 *  squads were filled without one, as one moved from Fantrax, skips it (Craig, 10 Dec 2026, on
 *  #2717). A draft row not yet started counts as to come even with squads filled by hand, where
 *  scoring's `stillToDraft` (../draft/draftRow.ts) counts the league as playing: its squads score
 *  until they are emptied for the draft. */
export async function draftToCome(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<boolean> {
  if (await draftIsOver(ctx, leagueId)) return false;
  return (await draftOf(ctx, leagueId)) !== null || !(await anyoneHeld(ctx, leagueId));
}

/** Until when Home links to `leagueId`'s draft report (S04.84): the first of `deadlines` after the
 *  draft ended, or null while it hasn't. */
export async function draftReportOf(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: LeagueDeadlines): Promise<HeldDraftReport> {
  const endedAt = (await draftOf(ctx, leagueId))?.endedAt;
  if (endedAt === undefined) return null;
  const after = [...deadlines.values()].filter((deadline): deadline is number => deadline !== null && deadline > endedAt);
  return { until: after.length === 0 ? null : Math.min(...after) };
}

/** How many of `teams` have no line-up in `gameweek`, as the deadline strip's Not set judges one
 *  (S12.9). */
async function withNoLineup(ctx: QueryCtx, leagueId: Id<"leagues">, teams: readonly Doc<"teams">[], gameweek: number): Promise<number> {
  const rows = await Promise.all(teams.map((team) => rowInForce(ctx, leagueId, team._id, gameweek)));
  return rows.filter((row) => row === null).length;
}

/** The caller and the league, if the caller runs it or, in a league with no commissioner, manages
 *  a team in it (spec/01 S01.2); anyone else is refused as runnerOf refuses them. */
async function readerOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  const email = await callerEmail(ctx);
  const league = await getLeague(ctx, leagueId);
  const anyManager = league.commissionerEmail === undefined && (await teamOf(ctx, leagueId, email)) !== undefined;
  if (!powersIn(league, email).runs && !anyManager) refuse(refusals.notRunner);
  return { email, league };
}

/** What needs whoever runs the league now, its line-ups `gameweek`'s: homeAt.ts's `clockAt` says
 *  which. */
export const jobs = query({
  args: { leagueId: v.id("leagues"), gameweek: v.union(v.number(), v.null()) },
  returns: runLeagueJobs,
  handler: async (ctx, { leagueId, gameweek }) => {
    const { email, league } = await readerOf(ctx, leagueId);
    const teams = await teamsOf(ctx, leagueId);
    const requests = await requestsWaiting(ctx, leagueId);
    const drafting = await draftToCome(ctx, leagueId);
    return {
      joinRequests: requests.rows.length,
      joinRequestsCut: requests.more,
      noLineup: gameweek === null || drafting ? 0 : await withNoLineup(ctx, leagueId, teams, gameweek),
      draftOrderNotSet: drafting && league.draftOrder === undefined && !(await draftHasStarted(ctx, leagueId)),
      tradesToReview: await tradesToReview(ctx, leagueId, email),
      noManager: teams.filter((team) => team.managerEmail === undefined).map((team) => team.name),
    };
  },
});
