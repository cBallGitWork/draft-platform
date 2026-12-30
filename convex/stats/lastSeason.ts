import type { QueryCtx } from "../_generated/server";
import type { PositionsNow } from "../positions/playerPositions";
import { lastPricedSeason, pointsPositionsOf, pricedAtOf, sumAt, sumsIn, type SeasonLine } from "./seasonPoints";

// Last season's points under the site's scoring as it stands, which auto-pick falls back on for a
// player the admin's ranking leaves out, or for every player while none is uploaded (spec/04, The
// queue and the ranking; #1094); in a classic league, classic's own points at his line, as its
// lists show (spec/22 `S22.25`). They are rows in playerSeasonPoints, as this season's are, priced
// whole by seasonPoints.ts's `rebuildPast`.

/** Each player's points last season where his card prices him now (seasonPoints.ts `pricedAtOf`:
 *  his line by `lineOf` in a classic league, else his main position, or with none the one he
 *  started most, as Scouting shows him: spec/19 `S19.10`), by his id: 0 for one named that season
 *  who played none, or whom neither places. A player missing from it wasn't in the
 *  Premier League last season: a newcomer. With none priced, everyone is. In a classic league one
 *  whose row was last set before rows kept lines is missing too, as its list shows him "—", until
 *  his row is priced again (#3415). */
export async function lastSeasonPoints(
  ctx: QueryCtx,
  positionsOf: PositionsNow,
  lineOf: (code: number) => Promise<SeasonLine>,
): Promise<ReadonlyMap<number, number>> {
  const season = await lastPricedSeason(ctx);
  if (season === null) return new Map();
  const points = new Map<number, number>();
  for (const [playerCode, row] of await sumsIn(ctx, season)) {
    const line = await lineOf(playerCode);
    const positions = await positionsOf(playerCode);
    // His starts are read only where they price him: never in a classic league, which goes by his line.
    const at = pricedAtOf(line === undefined ? await pointsPositionsOf(ctx, playerCode, positions) : positions, line);
    const sum = at === null ? 0 : sumAt(row, at);
    if (sum !== null) points.set(playerCode, sum);
  }
  return points;
}
