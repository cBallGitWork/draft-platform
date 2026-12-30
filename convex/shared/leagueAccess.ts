import { getAuthUserId } from "@convex-dev/auth/server";
import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { adminEmail } from "../signIn/allowedEmails";
import { isEmailAddress, normaliseEmail } from "../signIn/emailAddress";
import { FEWEST_TEAMS, LEAGUE_NAME_MAX, MOST_TEAMS, TEAM_COLOURS_MOST, TEAM_NAME_MAX } from "../leagues/leagueLimits";
import { leagueOpens } from "../leagues/leagueOpens";
import { playerByCode } from "../football/clubs/players";
import { refuse } from "./refuse";

// Who may do what in a league (spec/13, Who runs it), checked on the server for every change.
// The admin may do anything anywhere; the commissioner runs one league; the co-commissioner has
// every commissioner power except naming or removing either of them, and deleting the league.
// It also holds the refusals' shared words and the reads of a league's teams.

/** Why a change was refused, as the person who asked is told it. */
export const refusals = {
  signedOut: "Sign in first.",
  noLeague: "That league doesn't exist.",
  noTeam: "That team isn't in this league.",
  noPlayer: "There's no such player in the Premier League.",
  notAdmin: "Only the admin can do that.",
  notRunner: "Only the league's commissioner, its co-commissioner or the admin can do that.",
  notNamer: "Only the league's commissioner or the admin can name or remove a commissioner or co-commissioner.",
  notCommissioner: "Only the league's commissioner can step down as its commissioner.",
  notTheCommissioner: "Only the league's commissioner can do that.",
  notCoCommissioner: "Only the league's co-commissioner can step down as its co-commissioner.",
  noOneToTakeOver: "There's no co-commissioner or other manager in the league to take the role on.",
  notSettingUp: "Only the manager running the league until the draft can hand it on.",
  alreadySettingUp: "You already run the league.",
  notDeleter: "Only the league's commissioner or the admin can delete it.",
  beingDeleted: "This league is being deleted, so nothing in it can change unless that is undone.",
  notBeingDeleted: "This league isn't being deleted.",
  notUndoer: "Only the league's commissioner or the admin can undo it.",
  tooLateToUndo: "It's too late to undo: the league is being deleted for good.",
  notManager: "Only the team's manager or the admin can do that.",
  runsNoTeam: "You don't run a team in this league.",
  notInLeague: "You aren't in this league.",
  blankName: "Give it a name.",
  teamNameTooLong: `A team's name is up to ${TEAM_NAME_MAX} characters.`,
  leagueNameTooLong: `A league's name is up to ${LEAGUE_NAME_MAX} characters.`,
  teamNameTaken: (name: string) => `A team in this league is already called "${name}".`,
  colourCount: `Pick one to ${TEAM_COLOURS_MOST} colours.`,
  maxOutOfRange: `A league holds ${FEWEST_TEAMS} to ${MOST_TEAMS} teams.`,
  belowTeams: (teams: number) => `The league already has ${teams} teams: the maximum can't go below that.`,
  full: (maxTeams: number) => `The league is full: it has all ${maxTeams} of its teams.`,
  draftStarted: "The league's draft has started, so no new team can join.",
  notVacated: "That team already has a manager.",
  noManager: "That team has no manager.",
  otherManager: "That team has a different manager now, so nobody was removed.",
  notEmail: (typed: string) => `"${typed}" isn't an email address.`,
  alreadyManager: (email: string) => `${email} already runs a team in this league.`,
  alreadyCommissioner: (email: string) => `${email} is already this league's commissioner.`,
} as const;

export { refuse };

/** The player with `code` a manager or commissioner asked for, or the refusal that there is no such
 *  player: here a missing one is a request gone wrong, not data. It lives here, not in players.ts,
 *  because the browser reads players.ts's words and must not load this file's server code. */
export async function playerOrRefuse(ctx: QueryCtx, code: number): Promise<Doc<"players">> {
  return (await playerByCode(ctx, code)) ?? refuse(refusals.noPlayer);
}

/** A typed email, as every email is stored (`normaliseEmail`), or a refusal when it is no address
 *  (`isEmailAddress`, which every door in asks). */
export function namedEmail(typed: string): string {
  const email = normaliseEmail(typed);
  if (!isEmailAddress(email)) refuse(refusals.notEmail(typed));
  return email;
}

/** The signed-in person's email, or null when signed out. */
export async function signedInEmail(ctx: QueryCtx): Promise<string | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  const user = await ctx.db.get("users", userId);
  // A session outlives its user only if the user row was deleted by hand.
  if (user === null) return null;
  if (user.email === undefined) throw new Error(`User ${userId} signed in without an email`);
  return user.email;
}

/** The signed-in person's email, or a refusal. */
export async function callerEmail(ctx: QueryCtx): Promise<string> {
  return (await signedInEmail(ctx)) ?? refuse(refusals.signedOut);
}

/** The league, or a refusal if it doesn't exist or is being deleted: a league being deleted is
 *  frozen, so every change to it starts here (spec/13, Deleting). */
export async function getLeague(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"leagues">> {
  const league = (await ctx.db.get("leagues", leagueId)) ?? refuse(refusals.noLeague);
  if (!leagueOpens(league)) refuse(refusals.beingDeleted);
  return league;
}

/** `getLeague`'s quiet twin, for work no one asked for in person (a scheduled job, the frame's
 *  reads): the league, or null when it is gone or frozen for deletion. Here, not in leagueOpens.ts,
 *  which the browser loads. */
export async function openLeagueOrNull(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"leagues"> | null> {
  const league = await ctx.db.get("leagues", leagueId);
  return league !== null && leagueOpens(league) ? league : null;
}

/** Whether this (normalised) email is the admin's. */
export const isAdmin = (email: string) => email === adminEmail();

/** What a person may do in a league, as `powersIn` judges it. */
export const leaguePowers = v.object({
  /** Names and removes the commissioner and co-commissioner, and deletes the league. */
  names: v.boolean(),
  /** Every other commissioner power. */
  runs: v.boolean(),
});
export type LeaguePowers = Infer<typeof leaguePowers>;

/** What this email may do in this league: the one rule, which "Your leagues" also sends the
 *  screens (myLeagues.ts) so they offer only what the server would allow. */
export function powersIn(league: Doc<"leagues">, email: string): LeaguePowers {
  const admin = isAdmin(email);
  const isCommissioner = email === league.commissionerEmail;
  return {
    names: admin || isCommissioner,
    // The set-up manager of a league with no commissioner runs it until its draft starts (S01.1).
    runs: admin || isCommissioner || email === league.coCommissionerEmail || email === league.setUpBy,
  };
}

/** A person's part in a league, which the admin's override alone isn't. Not "role": in the
 *  glossary that is a player's job in a slot. "setting-up" is running a league with no
 *  commissioner until its draft starts (spec/01 S01.1). */
export const leaguePart = v.union(v.literal("commissioner"), v.literal("co-commissioner"), v.literal("manager"), v.literal("setting-up"));
export type LeaguePart = Infer<typeof leaguePart>;

/** This email's parts in the league, given the team it manages there, if any. */
export function partsIn(league: Doc<"leagues">, email: string, team: Doc<"teams"> | undefined): LeaguePart[] {
  const parts: LeaguePart[] = [];
  if (email === league.commissionerEmail) parts.push("commissioner");
  if (email === league.coCommissionerEmail) parts.push("co-commissioner");
  if (team) parts.push("manager");
  // Team or not, whoever sets up a league with no commissioner is in it until its draft (S01.1).
  if (email === league.setUpBy) parts.push("setting-up");
  return parts;
}

/** Whether this email is the league's commissioner or the admin: who still sees a league being
 *  deleted and may undo it, whichever of them deleted it (spec/13, Deleting). The co-commissioner
 *  and the managers don't. */
export function seesWhileDeleted(league: Doc<"leagues">, email: string): boolean {
  return email === league.commissionerEmail || isAdmin(email);
}

/** The caller, if the caller is the admin (spec/15, The admin). */
export async function adminOf(ctx: QueryCtx): Promise<string> {
  const email = await callerEmail(ctx);
  if (!isAdmin(email)) refuse(refusals.notAdmin);
  return email;
}

/** The caller and the league, if the caller holds `power` in it; otherwise `refusal`. */
async function callerWith(ctx: QueryCtx, leagueId: Id<"leagues">, power: keyof LeaguePowers, refusal: string) {
  const email = await callerEmail(ctx);
  const league = await getLeague(ctx, leagueId);
  if (!powersIn(league, email)[power]) refuse(refusal);
  return { email, league };
}

/** The caller and the league, if the caller may run it. */
export function runnerOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return callerWith(ctx, leagueId, "runs", refusals.notRunner);
}

/** The caller and the league, if the caller may name its commissioner and co-commissioner. */
export function namerOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return callerWith(ctx, leagueId, "names", refusals.notNamer);
}

/** The caller and the league, if the caller runs it or a team in it. */
export async function memberOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  const email = await callerEmail(ctx);
  const league = await getLeague(ctx, leagueId);
  const team = await teamOf(ctx, leagueId, email);
  if (!powersIn(league, email).runs && !team) refuse(refusals.notInLeague);
  return { email, league, team };
}

/** The caller, the league and the caller's own team in it; otherwise the refusal, in this order:
 *  signed out, no such league (or being deleted), running no team there. Being the league's
 *  commissioner or the admin doesn't count: these are a manager's own team's pages. */
export async function managerOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  const email = await callerEmail(ctx);
  const league = await getLeague(ctx, leagueId);
  const team = (await teamOf(ctx, leagueId, email)) ?? refuse(refusals.runsNoTeam);
  return { email, league, team };
}

/** The caller's team in the league, or the refusal that they run none. Unlike `managerOf`, a
 *  stranger is told they aren't in the league (memberOf), and only a member who runs no team (its
 *  commissioner, say) is told they run none: the refusals a manager's own lists have always given. */
export async function ownTeam(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"teams">> {
  return (await memberOf(ctx, leagueId)).team ?? refuse(refusals.runsNoTeam);
}

/** `managerOf`'s quiet twin, for what the frame asks on every page: the caller, the league and
 *  his team, or null, never a refusal, when he is signed out, the league is gone or frozen for
 *  deletion, or he runs no team in it. */
export async function ownTeamOrNone(ctx: QueryCtx, leagueId: Id<"leagues">) {
  const email = await signedInEmail(ctx);
  const league = await openLeagueOrNull(ctx, leagueId);
  if (email === null || league === null) return null;
  const team = await teamOf(ctx, leagueId, email);
  return team === undefined ? null : { email, league, team };
}

/** The caller and the league, if the caller may delete it (spec/13, Deleting). */
export function deleterOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return callerWith(ctx, leagueId, "names", refusals.notDeleter);
}

/** Every team in the league, in the order they were made. A league never holds more than
 *  MOST_TEAMS, so this reads them all. */
export function teamsOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"teams">[]> {
  return ctx.db
    .query("teams")
    .withIndex("by_leagueId_and_number", (q) => q.eq("leagueId", leagueId))
    .take(MOST_TEAMS);
}

/** The team, if it is in the league; otherwise a refusal. */
export async function teamIn(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">): Promise<Doc<"teams">> {
  const team = await ctx.db.get("teams", teamId);
  if (team === null || team.leagueId !== leagueId) refuse(refusals.noTeam);
  return team;
}

/** The team this email manages in the league, if any: one at most, as putOnTeam keeps it (teams.ts). */
export async function teamOf(ctx: QueryCtx, leagueId: Id<"leagues">, email: string): Promise<Doc<"teams"> | undefined> {
  return (await teamsOf(ctx, leagueId)).find((team) => team.managerEmail === email);
}
