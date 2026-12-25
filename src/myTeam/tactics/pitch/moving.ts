import type { DragEvent } from "react";
import type { SquadMember } from "../lineupEdits";
import type { DropTarget, Reach } from "../swaps";

// Moving a player on the Tactics tab, whichever game mode the league plays (spec/05, Moving
// players): the pitch, the Selection table and both editors read it.

/** Who is picked up and how to move him: the page holds it, as the squad beside picks up too. */
export type Moving = {
  picked: SquadMember | null;
  /** Where the player picked up can go, lit; null with nobody picked up. */
  reach: Reach | null;
  /** The player whose panel is open, tapped on the pitch or in a row; null with none. */
  selected: number | null;
  /** A click, a tap or Enter on a player: opens his panel and picks him up, or on the player in
   *  hand, puts him down and closes it. */
  onSelect(playerCode: number): void;
  /** A drag starting: picks him up, whoever was. */
  onGrab(playerCode: number): void;
  /** Swapped with the player, on the pitch or the bench: a lit one tapped. */
  onSwap(playerCode: number): void;
  /** The player picked up dropped on a cell of the pitch, on a player in the Selection table, or on
   *  the bench's plate: swapped where he may be, the refusal said where not. */
  onDrop(target: DropTarget): void;
  onDragEnd(): void;
};

/** Every drag carries the player's code, as some browsers start no drag without data. */
export function startDrag(event: DragEvent, playerCode: number, moving: Moving) {
  event.dataTransfer.setData("text/plain", String(playerCode));
  event.dataTransfer.effectAllowed = "move";
  moving.onGrab(playerCode);
}

/** What lets a drop land, while `takes` holds: the browser takes none unless the drag over it is
 *  answered. */
export const dropTarget = (takes: boolean, onTake: () => void) => ({
  onDragOver: (event: DragEvent) => {
    if (takes) event.preventDefault();
  },
  onDrop: (event: DragEvent) => {
    if (!takes) return;
    event.preventDefault();
    event.stopPropagation();
    onTake();
  },
});
