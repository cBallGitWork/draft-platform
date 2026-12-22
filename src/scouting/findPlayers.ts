// Scouting's name box. Pure, so the tests and the screens share it.

import { folded } from "../../convex/shared/foldedLetters";
import type { ListedPlayer } from "./seam";

/** The players whose short or full name holds `typed`, folded to plain letters: Scouting's name
 *  box. Every player while it is empty. */
export function namedPlayers<Player extends ListedPlayer>(players: readonly Player[], typed: string): Player[] {
  const text = folded(typed.trim());
  return text === "" ? [...players] : players.filter((player) => [player.name, player.fullName].some((each) => folded(each).includes(text)));
}
