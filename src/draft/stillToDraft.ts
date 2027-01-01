import { AREA_OF_POSITION, AREAS, areasOf, type Area, type SlotPosition } from "../../convex/lineup/pitch";
import type { LeaguePosition, Position } from "../../convex/positions/positionTables";
import { isLine } from "../../convex/shared/lineNames";
import type { DraftBoard } from "./seam";

// What a team must still draft, for a man refused because he'd leave it short (S04.86).

/** What a team's squad is short of: its areas' minimums (S04.48), and its eleven (S04.76). */
export type StillNeeds = Pick<DraftBoard, "stillNeed" | "stillNeedForEleven">;

/** One of them: so many of an area's players, or of a position's. */
export type Need = { area: Area; count: number } | { position: SlotPosition; count: number };

/** The areas a man plays, none for a classic league's line. */
export const areasPlayed = (positions: readonly LeaguePosition[]): Area[] => areasOf(positions.filter((position): position is Position => !isLine(position)));

/** What a team must still draft when a man who plays `positions` is refused, back to front: each
 *  area it is short of its minimum in, as "You still need" names it. Where its eleven lacks more
 *  there, or he plays there himself, the positions are named, so a full-back is never refused for
 *  "1 defender" when it is a centre-back the team lacks. */
export function stillToDraft({ stillNeed, stillNeedForEleven }: StillNeeds, positions: readonly LeaguePosition[]): Need[] {
  const his = areasPlayed(positions);
  return AREAS.flatMap((area): Need[] => {
    const minimum = stillNeed.find((need) => need.area === area)?.count ?? 0;
    const lacking = stillNeedForEleven.filter(({ position }) => AREA_OF_POSITION[position] === area);
    const lacked = lacking.reduce((total, { count }) => total + count, 0);
    const named = lacked > minimum || (lacked > 0 && his.includes(area)) ? lacking : [];
    const rest = named.length > 0 ? minimum - lacked : minimum;
    return [...named, ...(rest > 0 ? [{ area, count: rest }] : [])];
  });
}
