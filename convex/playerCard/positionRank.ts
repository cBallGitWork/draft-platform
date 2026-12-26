import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { slotPosition } from "../lineup/pitchShape";
import { cardLinesIn } from "../positions/playerLines";
import { leaguePositions, ourPositions, type LeaguePosition } from "../positions/positionTables";
import { line } from "../schema";
import { positionListFrom } from "../positions/playerPositions";
import { howPositionsCount } from "../positions/positionSettings";
import { rankOfPlayer } from "./cardPoints";
import { currentScoutingPlayersOf } from "../scouting/playersList";
import { checkScoutingPlayersHeld } from "../scouting/scoutingPlayers";
import { shownSeasonPoints } from "../scouting/shownSeasonPoints";
import { memberOf } from "../shared/leagueAccess";
import { currentClubs } from "../football/clubs/players";

// His rank at the position the card's switch is on (spec/12 S12.1; Craig, 9 Nov 2026, on #1027:
// "ranked by base points this season against every player holding that position (owned or free),
// as Scouting totals them, ties sharing a place", "4th of 112 MID"). Each player is totalled at
// that position, so a two-position player is ranked on what the card's figure shows there. Each
// player is read from his one Scouting row, as the list reads him (scoutingPlayers.ts). Its own
// query, apart from the card's, so the card doesn't re-run whenever any player's points move.

const positionRank = v.object({
  /** His place, 1 for the most points, a tie sharing the higher place; null while he has no
   *  points (Scouting's "—") or isn't a current Premier League player holding the position. */
  place: v.union(v.number(), v.null()),
  /** Every current player holding the position. */
  of: v.number(),
});
export type PositionRank = Infer<typeof positionRank>;

/** His rank at `position` among every current player holding it, by the season points Scouting
 *  shows (shownSeasonPoints.ts: last season's before the new season's first match is priced),
 *  totalled at that position; in a classic league its position is a line (spec/22 `S22.22`). Anyone not in the league is refused. */
export const atPosition = query({
  args: { leagueId: v.id("leagues"), playerId: v.number(), position: v.union(slotPosition, line) },
  returns: positionRank,
  handler: async (ctx, { leagueId, playerId, position }) => {
    await memberOf(ctx, leagueId);
    const players = await currentScoutingPlayersOf(ctx, await currentClubs(ctx));
    if (players.length === 0) await checkScoutingPlayersHeld(ctx);
    const how = await howPositionsCount(ctx, leagueId);
    const { pointsOf } = await shownSeasonPoints(ctx, leagueId);
    const lineOf = await cardLinesIn(ctx, leagueId);
    const playing = await Promise.all(
      players.map(async ({ playerId, positions }) => {
        const at = await lineOf(playerId);
        const shown: readonly LeaguePosition[] = leaguePositions(positionListFrom(positions, how), at);
        // A classic league totals him by his line alone (`S22.19`), so pointsOf reads no position there.
        return shown.includes(position) ? [{ playerId, points: pointsOf(playerId, at === undefined ? ourPositions([position]) : [], at) }] : [];
      }),
    );
    const points = playing.flat();
    return { place: rankOfPlayer(points, playerId), of: points.length };
  },
});
