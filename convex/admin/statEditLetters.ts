import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { clubsByCode, playerNameOf } from "../football/clubs/players";
import { fixtureByCode, matchName } from "../football/matches/fixtures";
import { hasBegun } from "../gameweekScorer/gameweekScores";
import { lineupsInGameweek } from "../lineup/lineups";
import { recordEvent } from "../mail/letters";
import { statEdit, type StatEdit } from "../schema";
import { everyLeague } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { matchRecordsOf } from "../stats/matchRecordReads";

// The admin's hand on a match's stats, a figure, a goal or an assist (admin/matchStatEdits.ts,
// stats/dubiousGoals.ts), moves the points of the men whose stats change in every league, so each
// league fielding one of them in a gameweek already begun is told by Mail (spec/15, The admin;
// spec/16 S16.5; #4445), as it is of a match moved (gameweeks/matchMoves.ts).

/** Each man's stats in the match as they stand, to tell after the admin's action whose changed. */
export type MatchStatsHeld = Map<number, string>;

/** The match's stats as they stand, before the admin's action. */
export async function statsHeld(ctx: QueryCtx, fixtureCode: number): Promise<MatchStatsHeld> {
  const rows = await matchRecordsOf(ctx, fixtureCode, "whose points the admin's action changes");
  return new Map(rows.map(({ playerCode, stats }) => [playerCode, JSON.stringify(stats)]));
}

/** Asks each league to file its letter on the admin's `edit` in the match, by `by`, naming the men whose
 *  stats it changed from `before`, each league in its own transaction (#1558). One that changed none,
 *  such as an assist settled the way the rules had it, tells no one. */
export async function tellStatEdit(ctx: MutationCtx, fixtureCode: number, before: MatchStatsHeld, by: string, edit: StatEdit): Promise<void> {
  const after = await statsHeld(ctx, fixtureCode);
  const playerCodes = [...new Set([...before.keys(), ...after.keys()])].filter((playerCode) => before.get(playerCode) !== after.get(playerCode));
  // Only a Premier League match counts in a league's gameweek.
  const fixture = await fixtureByCode(ctx, fixtureCode);
  if (playerCodes.length === 0 || fixture === null || fixture.gameweek === null) return;
  const args = { fixtureCode, matchName: await matchName(clubsByCode(ctx), fixture), gameweek: fixture.gameweek, by, edit, playerCodes };
  for (const league of await everyLeague(ctx, "so some wouldn't hear that the admin changed a match's stats")) {
    await ctx.scheduler.runAfter(0, internal.admin.statEditLetters.tellLeague, { leagueId: league._id, ...args });
  }
}

/** The men of `playerCodes` some team in the league fields in the gameweek, starting or on the bench:
 *  those whose points there are its teams'. */
export async function fieldedIn(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number, playerCodes: Iterable<number>): Promise<number[]> {
  const teamIds = (await teamsOf(ctx, leagueId)).map(({ _id }) => _id);
  const fielded = new Set<number>();
  for (const { starters, bench } of (await lineupsInGameweek(ctx, leagueId, teamIds, gameweek)).values()) {
    for (const playerCode of [...bench, ...starters.map((starter) => starter.playerCode)]) fielded.add(playerCode);
  }
  return [...playerCodes].filter((playerCode) => fielded.has(playerCode));
}

/** The league's letter on the admin's `edit`: filed only where its gameweek has begun and a team
 *  fields one of the men whose stats it changed, naming those men. */
export const tellLeague = internalMutation({
  args: {
    leagueId: v.id("leagues"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    /** The admin, by email. */
    by: v.string(),
    edit: statEdit,
    playerCodes: v.array(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, { leagueId, fixtureCode, matchName, gameweek, by, edit, playerCodes }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !(await hasBegun(ctx, league, gameweek))) return null;
    const fielded = await fieldedIn(ctx, leagueId, gameweek, playerCodes);
    if (fielded.length === 0) return null;
    const players = await Promise.all(fielded.map((playerCode) => playerNameOf(ctx, playerCode)));
    await recordEvent(ctx, leagueId, by, { kind: "matchStatsEdited", fixtureCode, matchName, gameweek, edit, players });
    return null;
  },
});
