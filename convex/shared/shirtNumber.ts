import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { placeOf } from "../squads/squadPlace";

// The number a man wears (#13, spec/05 Squad numbers), for every screen that draws his shirt; his
// manager sets it in squads/squadNumbers.ts.

/** The number on his shirt: his manager's, else his club's, else none. `player` is null for one the
 *  football sync doesn't hold. */
export const shirtNumber = (given: number | undefined, player: Pick<Doc<"players">, "clubNumber"> | null): number | null =>
  given ?? player?.clubNumber ?? null;

/** The number a man wears for `teamId` now: the one its manager gave him while the team holds him,
 *  else his club's, else none. */
export async function numberNow(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  playerCode: number,
  player: Pick<Doc<"players">, "clubNumber"> | null,
): Promise<number | null> {
  const place = await placeOf(ctx, leagueId, playerCode);
  return shirtNumber(place?.teamId === teamId ? place.number : undefined, player);
}
