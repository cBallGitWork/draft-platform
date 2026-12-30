import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { isAdmin, leaguePowers, leaguePart, powersIn, partsIn, seesWhileDeleted, teamsOf } from "../shared/leagueAccess";
import { leagueDeletion } from "../schema";
import { LEAGUES_SHOWN } from "./leagueLimits";
import { takeShown } from "../shared/cappedRead";
import { teamColours } from "../shared/teamColours";
import { hasOpenedALink } from "../signIn/signInLinks";
import { noLinkReply } from "../signIn/signInReplies";

// "Your leagues" (spec/12): each league the signed-in person has a part in, or, for the admin, who
// keeps an override on every league (spec/15), every league.

export const leagueSummary = v.object({
  leagueId: v.id("leagues"),
  name: v.string(),
  /** The person's parts in it; none for the admin in a league he has no part in. Whether he is the
   *  commissioner is said here, never by sending the commissioner's address (#4116). */
  roles: v.array(leaguePart),
  /** What the person may do in it, as the server judges every change (powersIn), so a screen
   *  offers a way in only to who may use it. */
  powers: leaguePowers,
  /** Only when the person runs it until a commissioner is named (spec/01 S01.1), which the admin's
   *  `powers` alone wouldn't say: he can't delete his account until then (spec/25 S25.10). */
  settingUp: v.optional(v.literal(true)),
  /** The team the person runs here, or null. */
  teamName: v.union(v.string(), v.null()),
  /** Its colours, first to third (spec/12 S12.32): none while it holds none or he runs no team. */
  teamColours,
  teams: v.number(),
  maxTeams: v.number(),
  /** For the admin only: what asking for the commissioner's sign-in link answered, when that
   *  wasn't "check your email" and they haven't signed in since, so a link that never went is seen. */
  unsentCommissionerLink: v.union(v.null(), v.object({ email: v.string(), reply: noLinkReply })),
  /** While it is being deleted (#75), which only its commissioner and the admin see: when it
   *  goes. */
  deletion: v.optional(leagueDeletion.pick("deletesAt")),
});
export type LeagueSummary = Infer<typeof leagueSummary>;

/** The commissioner's link that didn't go, until they sign in some other way. */
async function unsentLinkOf(ctx: QueryCtx, league: Doc<"leagues">): Promise<LeagueSummary["unsentCommissionerLink"]> {
  const link = league.commissionerLink;
  if (!link || link.reply === "checkYourEmail") return null;
  return (await hasOpenedALink(ctx, link.email)) ? null : { email: link.email, reply: link.reply };
}

/** A person's leagues by name, and whether any read of them held more than LEAGUES_SHOWN, so some
 *  are missing from `leagues`. */
export type LeagueList = { leagues: LeagueSummary[]; cut: boolean };

/** `whileDeleted: "counted"` keeps a league being deleted even from someone who doesn't see it
 *  (seesWhileDeleted), for a rule it holds until it is gone for good: names (#4797). */
export async function leaguesOf(ctx: QueryCtx, email: string, { whileDeleted = "hidden" }: { whileDeleted?: "hidden" | "counted" } = {}): Promise<LeagueList> {
  let cut = false;
  /** The first LEAGUES_SHOWN rows, noting whether there were more. */
  async function shown<Row>(rows: { take(count: number): Promise<Row[]> }): Promise<Row[]> {
    const { rows: first, more } = await takeShown(rows, LEAGUES_SHOWN);
    cut ||= more;
    return first;
  }
  const commissioned = await shown(ctx.db.query("leagues").withIndex("by_commissionerEmail", (q) => q.eq("commissionerEmail", email)));
  const coCommissioned = await shown(ctx.db.query("leagues").withIndex("by_coCommissionerEmail", (q) => q.eq("coCommissionerEmail", email)));
  const setUp = await shown(ctx.db.query("leagues").withIndex("by_setUpBy", (q) => q.eq("setUpBy", email)));
  const managed = await shown(ctx.db.query("teams").withIndex("by_managerEmail", (q) => q.eq("managerEmail", email)));

  const admin = isAdmin(email);
  const leagues = new Map<Id<"leagues">, Doc<"leagues">>();
  for (const league of [...commissioned, ...coCommissioned, ...setUp]) leagues.set(league._id, league);
  for (const team of managed) {
    const league = await ctx.db.get("leagues", team.leagueId);
    if (!league) throw new Error(`Team ${team._id} is in league ${team.leagueId}, which doesn't exist`);
    leagues.set(league._id, league);
  }
  if (admin) for (const league of await shown(ctx.db.query("leagues"))) leagues.set(league._id, league);

  const summaries = [];
  for (const league of leagues.values()) {
    const { deletion } = league;
    if (deletion && whileDeleted === "hidden" && !seesWhileDeleted(league, email)) continue;
    const teams = await teamsOf(ctx, league._id);
    const team = teams.find((each) => each.managerEmail === email);
    summaries.push({
      leagueId: league._id,
      name: league.name,
      roles: partsIn(league, email, team),
      powers: powersIn(league, email),
      ...(league.setUpBy === email && { settingUp: true as const }),
      teamName: team?.name ?? null,
      teamColours: team?.colours ?? [],
      teams: teams.length,
      maxTeams: league.maxTeams,
      unsentCommissionerLink: admin ? await unsentLinkOf(ctx, league) : null,
      deletion: deletion && { deletesAt: deletion.deletesAt },
    });
  }
  return { leagues: summaries.sort((a, b) => a.name.localeCompare(b.name)), cut };
}
