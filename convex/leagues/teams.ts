import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { admitEmail } from "../signIn/allowedEmails";
import {
  adminOf,
  callerEmail,
  getLeague,
  isAdmin,
  managerOf,
  namedEmail,
  refuse,
  refusals,
  runnerOf,
  teamIn,
  teamsOf,
} from "../shared/leagueAccess";
import { nameKey, typedName } from "../shared/typedText";
import { nameOnJoining } from "../signIn/displayName";
import { fileLetter, recordEvent } from "../mail/letters";
import { pickColoursLetter } from "../mail/letterWords";
import { fileToNewManager } from "../mail/deadlineLetter";
import { closeOffersOfTeam } from "../trades/tradeClose";
import { passReviews } from "../trades/tradeReviewers";
import { withdrawClaimsOfTeam } from "../waivers/waiverClaims";
import { seasonRules } from "../rules/rulesHistory";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { storeBegunFixtures } from "../table/playedFixtures";
import { askLateVoters } from "./askVoters";
import { endAskOf } from "./commissionerAsks";
import { passSetUpRoleOn } from "./leagues";
import { keepCurrentLeague } from "./lastLeague";
import { TEAM_COLOURS_MOST, TEAM_NAME_MAX } from "./leagueLimits";
import { startingColours, teamColours } from "../shared/teamColours";
import { cancelLiveInvites, waitingRequestOf } from "../joining/liveInvites";
import { draftHasStarted, draftOf } from "../draft/draftRow";
import { rescheduleIfOnTheClock } from "../draft/draftClock";
import { takeBackFromAutoPick } from "../draft/autoPickSwitch";
import { clearDraftLists } from "../draft/draftLists";
import { clearShortlist } from "../scouting/shortlist";

// A league's teams and their managers (#24, spec/13, Teams and Leaving). Each change files an
// event for Mail (#26). One manager runs one team; a team whose manager goes stays, vacated.

/** A new team's name until its manager renames it: "Team 3". */
export const teamNumbered = (number: number) => `Team ${number}`;

/** The first "Team N" free in the league, from the new team's own number. */
function startingName(teams: Doc<"teams">[], number: number): string {
  const taken = new Set(teams.map((team) => nameKey(team.name)));
  let free = number;
  while (taken.has(nameKey(teamNumbered(free)))) free += 1;
  return teamNumbered(free);
}

/** Whether this email may join the league (spec/13, Teams), given its `teams` and whether its
 *  draft has started: the vacated team `vacatedTeamId` it would take, or null for a new team;
 *  otherwise a refusal. No new team joins once the draft has started (spec/04, Starting it; Craig,
 *  4 Nov 2026, on #1089), though a vacated team can still be taken. putOnTeam and an invite
 *  (invites.ts) both check here, so they refuse alike. */
export function checkCanJoin(
  teams: Doc<"teams">[],
  league: Doc<"leagues">,
  email: string,
  vacatedTeamId: Id<"teams"> | undefined,
  draftStarted: boolean,
): Doc<"teams"> | null {
  if (teams.some((team) => team.managerEmail === email)) refuse(refusals.alreadyManager(email));
  if (vacatedTeamId !== undefined) {
    const vacated = teams.find((team) => team._id === vacatedTeamId) ?? refuse(refusals.noTeam);
    if (vacated.managerEmail !== undefined) refuse(refusals.notVacated);
    return vacated;
  }
  if (!hasRoomForNewTeam(teams, league, draftStarted)) {
    refuse(draftStarted ? refusals.draftStarted : refusals.full(league.maxTeams));
  }
  return null;
}

/** Whether a new team can be made: the league is under its maximum and its draft hasn't started
 *  (spec/13, Teams; spec/04, Starting it). checkCanJoin refuses by it and the invites page shows it. */
export function hasRoomForNewTeam(teams: Doc<"teams">[], league: Doc<"leagues">, draftStarted: boolean): boolean {
  return !draftStarted && teams.length < league.maxTeams;
}

/** Makes this email a manager in the league: of the vacated team `vacatedTeamId`, or of a new
 *  team while the league is under its maximum (spec/13, Teams), and lets them sign in. A request of
 *  theirs waiting to join the league is settled, whichever way they got in, and a letter asks them to
 *  pick the team's colours (S12.33), in Needs you until they do (mail/needsYou.ts), and one taking
 *  a team over after the league's deadline letters went gets its own (S16.14; #4355). Every
 *  refusal comes before anything is written, so a caller may catch one: invites (#73) do. */
export async function putOnTeam(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  email: string,
  vacatedTeamId: Id<"teams"> | undefined,
): Promise<{ teamId: Id<"teams">; teamName: string }> {
  const teams = await teamsOf(ctx, league._id);
  const vacated = checkCanJoin(teams, league, email, vacatedTeamId, await draftHasStarted(ctx, league._id));
  await keepCurrentLeague(ctx, email);

  let teamId: Id<"teams">;
  let teamName: string;
  if (vacated !== null) {
    // A new manager has opened nothing yet, so Continue leads him to Tactics afresh (lineup/lineupDue.ts),
    // and he picks for himself: the commissioner's "I'll pick for this one" comes off (Craig, 5 Nov 2026; #1095).
    // Handing the team on switches its auto team off (spec/09, The auto team; #1207).
    await ctx.db.patch("teams", vacated._id, {
      managerEmail: email,
      tacticsOpenedInGameweek: undefined,
      commissionerPicks: undefined,
      autoTeam: undefined,
      // He keeps its colours but is asked to choose them himself (S12.33; Craig, 10 Dec 2026, on #2795).
      coloursChosen: undefined,
    });
    // And he starts off auto-pick, whatever the manager before him ran up or chose (spec/04, Auto-pick); told if he is up next (#4210).
    const draft = await draftOf(ctx, league._id);
    if (draft !== null) await takeBackFromAutoPick(ctx, league, draft, vacated);
    // And with empty lists: auto-pick used the old manager's while the team had none, and he never sees them (S04.15).
    await clearDraftLists(ctx, vacated._id);
    // And an empty shortlist; the team's scout reports and saved tactics stay with it (S19.7).
    await clearShortlist(ctx, vacated._id);
    // And a trade of the team's in review is now his: if he was its reviewer, it goes to whoever is next (spec/08).
    await passReviews(ctx, league._id);
    ({ _id: teamId, name: teamName } = vacated);
  } else {
    // A new team redraws the round robin, so the gameweeks already begun are stored first (#137).
    await storeBegunFixtures(ctx, league, await seasonRules(ctx, league._id), await leagueDeadlines(ctx, league._id), Date.now());
    const number = teams.length + 1;
    teamName = startingName(teams, number);
    const colours = startingColours(teams, Math.random);
    teamId = await ctx.db.insert("teams", { leagueId: league._id, number, name: teamName, managerEmail: email, colours });
  }
  await admitEmail(ctx, email);
  await nameOnJoining(ctx, league, email);
  await fileLetter(ctx, league, "colours", [email], pickColoursLetter(teamName, vacated !== null));
  // A commissioner vote running counts him now, so he is asked for his vote (S01.8, #4353).
  await askLateVoters(ctx, league._id);
  await fileToNewManager(ctx, league, teamId, email);
  const request = await waitingRequestOf(ctx, league._id, email);
  if (request !== null) await ctx.db.patch("joinRequests", request._id, { decision: "approved" });
  return { teamId, teamName };
}

/** spec/13, Teams: the admin names a team's manager directly, from the CLI (docs/setup.md); the
 *  league's runners invite people instead: "admin only (not commissioner or co-commissioner)"
 *  (Craig, 22 Oct 2026). */
export const addManager = mutation({
  args: { leagueId: v.id("leagues"), email: v.string(), teamId: v.optional(v.id("teams")) },
  returns: v.id("teams"),
  handler: async (ctx, args) => {
    const by = await adminOf(ctx);
    const league = await getLeague(ctx, args.leagueId);
    const email = namedEmail(args.email);
    const { teamId, teamName } = await putOnTeam(ctx, league, email, args.teamId);
    await recordEvent(ctx, league._id, by, { kind: "managerAdded", email, teamId, teamName });
    return teamId;
  },
});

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

/** The team `teamId` and who asks to change it, refused unless they are its manager or the admin
 *  and its league can change: its name (rename) and colours (setColours) alike, and reading them to change (ofTeam). */
async function teamToChange(ctx: QueryCtx, teamId: Id<"teams">): Promise<{ by: string; team: Doc<"teams"> }> {
  const by = await callerEmail(ctx);
  const team = (await ctx.db.get("teams", teamId)) ?? refuse(refusals.noTeam);
  if (by !== team.managerEmail && !isAdmin(by)) refuse(refusals.notManager);
  await getLeague(ctx, team.leagueId);
  return { by, team };
}

/** spec/13, Teams: a team's manager (or the admin) renames it, unique in the league and up to
 *  TEAM_NAME_MAX characters. */
export const rename = mutation({
  args: { teamId: v.id("teams"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { by, team } = await teamToChange(ctx, args.teamId);
    const name = typedName(args.name, TEAM_NAME_MAX, { blank: refusals.blankName, tooLong: refusals.teamNameTooLong });
    if (name === team.name) return null;
    const teams = await teamsOf(ctx, team.leagueId);
    if (teams.some((other) => other._id !== team._id && nameKey(other.name) === nameKey(name))) {
      refuse(refusals.teamNameTaken(name));
    }
    await ctx.db.patch("teams", team._id, { name });
    await recordEvent(ctx, team.leagueId, by, { kind: "teamRenamed", teamId: team._id, from: team.name, to: name });
    return null;
  },
});

/** spec/12, Team colours: a team's manager (or the admin) sets its one to three colours from the
 *  palette, first to third (S12.26, S12.32; Craig, 19 Nov 2026, on #2684: "Its manager or the admin"). */
export const setColours = mutation({
  args: { teamId: v.id("teams"), colours: teamColours },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { by, team } = await teamToChange(ctx, args.teamId);
    if (args.colours.length === 0 || args.colours.length > TEAM_COLOURS_MOST) refuse(refusals.colourCount);
    // Its manager saving them counts as choosing, the random ones included; the admin's doesn't, so
    // the manager is still asked to pick (S12.33).
    await ctx.db.patch("teams", team._id, { colours: args.colours, ...(by === team.managerEmail && { coloursChosen: true as const }) });
    return null;
  },
});

export const teamSettings = v.object({
  teamId: v.id("teams"),
  name: v.string(),
  colours: teamColours,
  /** Whether its manager has saved its colours yet (S12.33). */
  coloursChosen: v.boolean(),
  /** The league's other teams: their names, so a taken one is said before Save (spec/13, Teams),
   *  and their colours, for the Preview's matchup (S12.27). */
  others: v.array(v.object({ name: v.string(), colours: teamColours })),
});
export type TeamSettings = Infer<typeof teamSettings>;

/** The caller's team's name and colours, for My team's Settings tab (S12.32, S12.33). Refused for
 *  anyone who runs no team in the league. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues") },
  returns: teamSettings,
  handler: async (ctx, { leagueId }) => {
    const { team } = await managerOf(ctx, leagueId);
    return settingsOf(ctx, team);
  },
});

/** Any one team's, for the admin to edit (spec/15, The admin), or its own manager: refused for
 *  anyone else, as its changes are. */
export const ofTeam = query({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams") },
  returns: teamSettings,
  handler: async (ctx, { leagueId, teamId }) => {
    const { team } = await teamToChange(ctx, teamId);
    if (team.leagueId !== leagueId) refuse(refusals.noTeam);
    return settingsOf(ctx, team);
  },
});

/** The team's settings, read with its league's teams: MOST_TEAMS rows at most. */
async function settingsOf(ctx: QueryCtx, team: Doc<"teams">): Promise<TeamSettings> {
  const teams = await teamsOf(ctx, team.leagueId);
  return {
    teamId: team._id,
    name: team.name,
    colours: team.colours ?? [],
    coloursChosen: team.coloursChosen === true,
    others: teams.filter((other) => other._id !== team._id).map(({ name, colours }) => ({ name, colours: colours ?? [] })),
  };
}
