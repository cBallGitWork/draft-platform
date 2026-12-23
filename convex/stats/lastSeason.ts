import type { QueryCtx } from "../_generated/server";
import { cardOpensAt } from "../gameweekScorer/cardPoints";
import type { PositionsNow } from "../positions/playerPositions";
import { lastPricedSeason, sumAt, sumsIn } from "./seasonPoints";

// Last season's points under the site's scoring as it stands, which auto-pick falls back on for a
// player the admin's ranking leaves out, or for every player while none is uploaded (spec/04, The
// queue and the ranking; #1094). They are rows in playerSeasonPoints, as this season's are, priced
// whole by seasonPoints.ts's `rebuildPast`.

/** Each player's points last season at his main position now (his card's, cardOpensAt), by his id: 0
 *  for one named that season who played none, or who has no position yet. A player missing from it
 *  wasn't in the Premier League last season: a newcomer. With none priced, everyone is. */
export async function lastSeasonPoints(ctx: QueryCtx, positionsOf: PositionsNow): Promise<ReadonlyMap<number, number>> {
  const season = await lastPricedSeason(ctx);
  if (season === null) return new Map();
  const points = new Map<number, number>();
  for (const [playerCode, row] of await sumsIn(ctx, season)) {
    const position = cardOpensAt(await positionsOf(playerCode));
    points.set(playerCode, position === null ? 0 : sumAt(row, { position })!);
  }
  return points;
}
