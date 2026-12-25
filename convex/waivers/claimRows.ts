import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { takeAllOrThrow } from "../shared/cappedRead";
import { heldPlayerByCode } from "../football/clubs/players";
import { CLAIMS_PER_TEAM_MOST } from "./waiverLimits";

// Pending waiver claims as they are held (#1198), read by whatever changes them (waiverClaims.ts),
// tries them (waiverRun.ts) or shows them.

/** The most claims a league holds that one read takes: every team at its ceiling (#1609), so the
 *  run never meets it. Past it a read throws rather than leave claims out. */
const CLAIMS_READ_MOST = MOST_TEAMS * CLAIMS_PER_TEAM_MOST;

/** The team's pending claims, first first. */
export function claimsOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">): Promise<Doc<"waiverClaims">[]> {
  return takeAllOrThrow(
    ctx.db.query("waiverClaims").withIndex("by_leagueId_and_teamId_and_rank", (q) => q.eq("leagueId", leagueId).eq("teamId", teamId)),
    CLAIMS_READ_MOST,
    `Team ${teamId} has more than ${CLAIMS_READ_MOST} claims, so they can't all be read`,
  );
}

/** Every pending claim in the league, team by team, each team's first first. */
export function leagueClaims(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"waiverClaims">[]> {
  return takeAllOrThrow(
    ctx.db.query("waiverClaims").withIndex("by_leagueId_and_teamId_and_rank", (q) => q.eq("leagueId", leagueId)),
    CLAIMS_READ_MOST,
    `League ${leagueId} has more than ${CLAIMS_READ_MOST} claims, so they can't all be read`,
  );
}

/** The log line for a claim naming a player the football sync doesn't hold. */
export const unheldClaimWords = (playerCode: number) => `A waiver claim names player ${playerCode}, whom the football sync doesn't hold`;

/** The name of a player a claim names, to claim or to drop: one is put in only for players the
 *  football sync holds, and it never deletes one. */
export async function claimedName(ctx: QueryCtx, playerCode: number): Promise<string> {
  return (await heldPlayerByCode(ctx, playerCode, unheldClaimWords(playerCode))).name;
}
