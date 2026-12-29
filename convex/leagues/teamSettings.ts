import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { callerEmail, getLeague, isAdmin, managerOf, refuse, refusals, teamsOf } from "../shared/leagueAccess";
import { nameKey, typedName } from "../shared/typedText";
import { recordEvent } from "../mail/letters";
import { TEAM_COLOURS_MOST, TEAM_NAME_MAX } from "./leagueLimits";
import { teamColours } from "../shared/teamColours";

// A team's name and colours (spec/13, Teams; spec/12, Team colours): its manager or the admin
// reads and changes them. A team's starting name and colours are given as it joins (teams.ts).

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
