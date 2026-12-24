import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../_generated/server";
import { leagueOpens } from "../leagues/leagueOpens";
import { fileEvent } from "../mail/letters";
import { takeAllOrThrow } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { lostPlayerName, playerByCode } from "../football/clubs/players";
import { adminEmail } from "../signIn/allowedEmails";
import { LOST_FROM_DATA, newestFirst, SQUAD_MOVES, squadRowsIn } from "./squadPlace";

// A squad player the football data no longer holds at all (S15.22): his squad row already shows as
// an error (S15.3), and the league's history says so once, as one line on News and on his team's
// Transactions, with no letter. Spotted after each football sync (../football/matches/afterFootballSync.ts),
// never by a read, so the line is written once however often a page is opened.

/** The most lines one team can hold: more than a season's squads would ever lose. Past it this
 *  throws rather than file a second line for a man. */
const LOST_LINES_MOST = 500;

/** The codes a team's history already has a line for. */
async function linedCodes(ctx: QueryCtx, teamId: Id<"teams">): Promise<Set<number>> {
  const lines = await takeAllOrThrow(
    ctx.db.query("leagueEvents").withIndex("by_teamId_and_kind_and_at", (q) => q.eq("event.teamId", teamId).eq("event.kind", LOST_FROM_DATA)),
    LOST_LINES_MOST,
    `Team ${teamId} has more than ${LOST_LINES_MOST} lines for players lost from the football data`,
  );
  return new Set(lines.flatMap(({ event }) => (event.kind === LOST_FROM_DATA ? [event.playerCode] : [])));
}

/** The name the team's latest squad move gave him, or his number where none did. */
async function lastNameOf(ctx: QueryCtx, teamId: Id<"teams">, playerCode: number): Promise<string> {
  const named = await Promise.all(
    SQUAD_MOVES.map((kind) =>
      ctx.db
        .query("leagueEvents")
        .withIndex("by_teamId_and_kind_and_at", (q) => q.eq("event.teamId", teamId).eq("event.kind", kind))
        .order("desc")
        .filter((q) => q.eq(q.field("event.playerCode"), playerCode))
        .first(),
    ),
  );
  const [latest] = named.filter((row) => row !== null).toSorted(newestFirst);
  return latest !== undefined && "playerName" in latest.event ? latest.event.playerName : lostPlayerName(playerCode);
}

/** One league's squads checked: each player on a team whom the football data doesn't hold gets his
 *  line, unless that team's history has one for him already. A league deleted or frozen for
 *  deletion is left alone. */
export const lineLostPlayersIn = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !leagueOpens(league)) return null;
    const rows = await squadRowsIn(ctx, leagueId);
    const lost: Doc<"squadPlayers">[] = [];
    for (const row of rows) if ((await playerByCode(ctx, row.playerCode)) === null) lost.push(row);
    if (lost.length === 0) return null;
    const teams = new Map((await teamsOf(ctx, leagueId)).map((team) => [team._id, team]));
    for (const { teamId, playerCode } of lost) {
      const team = teams.get(teamId);
      if (team === undefined) throw new Error(`Player ${playerCode} is held by team ${teamId}, which isn't in league ${leagueId}`);
      if ((await linedCodes(ctx, teamId)).has(playerCode)) continue;
      const playerName = await lastNameOf(ctx, teamId, playerCode);
      await fileEvent(ctx, leagueId, adminEmail(), { kind: LOST_FROM_DATA, playerCode, playerName, teamId, teamName: team.name });
    }
    return null;
  },
});
