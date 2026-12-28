import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { findRow } from "../positions/playerPositions";
import { mostStartedPosition, type Start } from "../positions/positions";
import type { Position } from "../positions/positionTables";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { lastPricedSeason, pricedAtOf, seasonPointsIn, seasonPriced, sumAt, sumsIn, type SeasonPointsOf } from "../stats/seasonPoints";

// The season points Scouting shows (spec/19, The players list), on the list and in compare alike.
// Before the new season's first match is priced, they are last season's, under the site's scoring
// as it stands now (Craig, 1 Nov 2026; #956): no league's overrides, so every league sees the same
// figure, as auto-pick's fallback does, and a newcomer not in last season's data is "—", sorted
// below every figure (Craig, 6 Nov 2026, taking the recommendations on #956). From the first match
// on, they are this season's, as his card adds them up in the league (seasonPoints.ts).

interface ShownSeasonPoints {
  /** The season the points are from, by the year it starts, while they are last season's, so the
   *  screen can say so ("Pts 25/26"); null while they are this season's. */
  lastSeason: number | null;
  pointsOf: SeasonPointsOf;
}

/** The positions Scouting prices his points at: his own, or with none the one his starts put him
 *  at most (spec/19, `S19.6`), so only a player no start places reads "—". */
export function pointsPositions(positions: Position[], starts: Start[]): Position[] {
  if (positions.length > 0) return positions;
  const most = mostStartedPosition(starts);
  return most === null ? [] : [most];
}

/** `pointsPositions` for the player `code`, his starts read off his row only when he has no
 *  position: his card, the squad pages and Player of the Season price him as Scouting does (#4144). */
export async function pointsPositionsOf(ctx: QueryCtx, code: number, positions: Position[]): Promise<Position[]> {
  if (positions.length > 0) return positions;
  return pointsPositions(positions, (await findRow(ctx, code))?.starts ?? []);
}

/** Each player's shown season points in the league. `only` reads just those players' rows; without
 *  it, every player's, as the list needs. Last season's are shown while the held season (the one
 *  the feed's matches are in) has no player priced and an earlier season is. */
export async function shownSeasonPoints(ctx: QueryCtx, leagueId: Id<"leagues">, only?: readonly number[]): Promise<ShownSeasonPoints> {
  const held = await heldFixturesSeason(ctx);
  if (held === null || !(await seasonPriced(ctx, held))) {
    const last = await lastPricedSeason(ctx);
    if (last !== null) {
      const rows = await sumsIn(ctx, last, only);
      return {
        lastSeason: last,
        // 0 for one in the data with no position yet, as auto-pick reads him (stats/lastSeason.ts).
        pointsOf: (playerCode, positions, line) => {
          const row = rows.get(playerCode);
          const at = pricedAtOf(positions, line);
          return row === undefined ? null : at === null ? 0 : sumAt(row, at);
        },
      };
    }
  }
  return { lastSeason: null, pointsOf: await seasonPointsIn(ctx, leagueId, only) };
}
