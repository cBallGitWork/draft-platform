import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { admitEmail } from "../signIn/allowedEmails";
import { adminOf, getLeague, namedEmail, refuse, refusals, teamsOf } from "../shared/leagueAccess";
import { nameKey } from "../shared/typedText";
import { nameOnJoining } from "../signIn/displayName";
import { fileLetter, recordEvent } from "../mail/letters";
import { pickColoursLetter } from "../mail/letterWords";
import { fileToNewManager } from "../mail/deadlineLetter";
import { passReviews } from "../trades/tradeReviewers";
import { seasonRules } from "../rules/rulesHistory";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { storeBegunFixtures } from "../table/playedFixtures";
import { askLateVoters } from "./askVoters";
import { keepCurrentLeague } from "./lastLeague";
import { startingColours } from "../shared/teamColours";
import { waitingRequestOf } from "../joining/liveInvites";
import { draftHasStarted, draftOf } from "../draft/draftRow";
import { takeBackFromAutoPick } from "../draft/autoPickSwitch";
import { clearDraftLists } from "../draft/draftLists";
import { clearShortlist } from "../scouting/shortlist";

// A league's teams and the managers joining them (#24, spec/13, Teams). Each change files an
// event for Mail (#26). One manager runs one team; a team whose manager goes stays, vacated
// (teamLeaving.ts). Its name and colours are changed in teamSettings.ts.

/** A new team's name until its manager renames it: "Team 3". */
export const teamNumbered = (number: number) => `Team ${number}`;
/** Whether `name` is one `teamNumbered` gives, so its manager has yet to name the team (S12.80). */
export const isNumberedName = (name: string) => /^Team [1-9]\d*$/.test(name);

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
  const noRoom = whyNoNewTeam(teams, league, draftStarted);
  if (noRoom !== null) refuse(noRoom);
  return null;
}

/** Why no new team can be made, or null when one can: the league is under its maximum and its
 *  draft hasn't started (spec/13, Teams; spec/04, Starting it). checkCanJoin refuses by it, and a
 *  commissioner's "Make your team" button says it (S13.23). */
export function whyNoNewTeam(teams: Doc<"teams">[], league: Doc<"leagues">, draftStarted: boolean): string | null {
  if (draftStarted) return refusals.draftStarted;
  return teams.length < league.maxTeams ? null : refusals.full(league.maxTeams);
}

/** Whether a new team can be made (whyNoNewTeam): the invites page shows it. */
export function hasRoomForNewTeam(teams: Doc<"teams">[], league: Doc<"leagues">, draftStarted: boolean): boolean {
  return whyNoNewTeam(teams, league, draftStarted) === null;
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
