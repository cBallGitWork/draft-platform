import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { playerPositionsNow } from "../positions/playerPositions";
import type { LeagueRules } from "../rules/leagueRulesShape";
import type { PlayerCode } from "../football/clubs/players";
import { lineupModeOf, type LineupMode, type PlayerPositions } from "../lineup/lineup";

// What checking a lineup reads of its players now: saving it, the first lineup, the auto team and
// the live check. Their positions, and the game mode it is judged in (lineup.ts `LineupMode`): a
// classic league's (spec/22, The lineup) carries each player's line and the league's line limits.
// Scoring reads them as the deadline kept them instead (stars/deadlineStars.ts).

/** Each player's positions now in the league (spec/06), where no lineup is judged. */
export async function heldPositionsOf(ctx: QueryCtx, leagueId: Id<"leagues">, playerCodes: readonly number[]): Promise<PlayerPositions> {
  const { positionsOf } = await playerPositionsNow(ctx, leagueId);
  return ofEach(playerCodes, positionsOf);
}

/** The positions of everyone a lineup names, and the mode it is judged in under `rules`, each one's
 *  line as it is now in the league: from one lookup, so each player's row is read once for both. */
export async function lineupPlayersIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  rules: LeagueRules,
  codes: readonly PlayerCode[],
): Promise<{ positions: PlayerPositions; mode: LineupMode }> {
  const { positionsOf, lineOf, movedFromOf } = await playerPositionsNow(ctx, leagueId);
  const movedFrom = new Map([...(await ofEach(codes, movedFromOf))].flatMap(([code, line]) => (line === null ? [] : [[code, line] as const])));
  return { positions: await ofEach(codes, positionsOf), mode: lineupModeOf(rules, await ofEach(codes, lineOf), movedFrom) };
}

/** What `read` gives of each player, by his code. */
async function ofEach<Held>(codes: readonly PlayerCode[], read: (code: PlayerCode) => Promise<Held>): Promise<Map<PlayerCode, Held>> {
  return new Map(await Promise.all(codes.map(async (code) => [code, await read(code)] as const)));
}
