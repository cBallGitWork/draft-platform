// The matchup preview's men (preview.ts) and how the opponent's eleven line up. preview.ts reads the
// men themselves from My team's and Scouting's previews, each one's match from Football's (#2455),
// and his points in it from his player card's (#2478).

import type { Line } from "../../convex/shared/lineNames";
import type { Area, Cell } from "../../convex/lineup/pitch";
import type { Position } from "../../convex/positions/positionTables";

/** A man: his id, name, club and squad number, his area and, a starter, his cell (a starter
 *  with none takes his area's next lane). He plays his club's match in Football's gameweek. */
export type Man = { playerId: number; name: string; clubId: number; number: number | null; area: Area; position: Position | null; cell: Cell | null; line: Line | null | undefined };
export type Men = { starters: Man[]; bench: Man[] };

/** The opponent's eleven's areas, in Scouting's order, a 3-4-3; the rest are his bench. */
export const THEIR_AREAS: readonly Area[] = ["goalkeeper", "defence", "defence", "defence", "midfield", "midfield", "midfield", "midfield", "attack", "attack", "attack"];
