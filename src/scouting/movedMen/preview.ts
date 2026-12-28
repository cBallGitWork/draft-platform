// The one man by a name on every preview screen that names him (#4242): Signings, News and the
// Transactions tab's bids read him here, so Martínez is Scouting's Martínez and Calvert-Lewin the
// squad's.

import type { Position } from "../../../convex/positions/positionTables";
import { previewClub } from "../../shared/preview";
import { previewListedPlayer, previewPlayers, type PreviewPlayer } from "../preview";

/** The men the preview's squad moves name whom Scouting's list doesn't hold, made up. */
const MOVED_MEN: Record<string, readonly [number, Position, Parameters<typeof previewClub>[0]]> = {
  "Strand Larsen": [9001, "ST", "WOL"],
  Ouattara: [9003, "W", "BRE"],
  Kudus: [9004, "W", "TOT"],
  Livramento: [9005, "FB", "NEW"],
  Konsa: [9006, "CB", "AVL"],
  Kamara: [9008, "CDM", "AVL"],
  Wissa: [9009, "ST", "NEW"],
  Minteh: [9010, "W", "BHA"],
};

/** The man by that name: Scouting's list's, or MOVED_MEN's. */
export function previewManOf(name: string): PreviewPlayer {
  const listed = previewPlayers.find((man) => man.name === name);
  if (listed !== undefined) return listed;
  const moved = MOVED_MEN[name];
  if (moved === undefined) throw new Error(`No preview man is named ${name}: add him to MOVED_MEN.`);
  const [code, position, club] = moved;
  return previewListedPlayer(code, name, name, previewClub(club), [position]);
}
