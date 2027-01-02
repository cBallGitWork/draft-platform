import type { Position } from "../../../convex/positions/positionTables";
import type { PositionsQueue } from "../seam";
import { flaggedWords, labelWords, proposedWords, removedWords, setAreaWords } from "./words";

// The Positions tab's one list (docs/design/approved/admin/1440.png), made from the queue's kinds.

/** Why a player waits for the admin, in the list's order. */
export const WAITING_KINDS = ["newSigning", "unplaced", "starts", "flagged", "removed"] as const;
export type WaitingKind = (typeof WAITING_KINDS)[number];

/** One row of the list: a player, and what waits on him; a player found by name who isn't waiting
 *  has no `kind`. `changing` is the position flagged or removed. */
export type PlayerRow = {
  key: string;
  playerId: number;
  name: string;
  fullName: string;
  clubId: number;
  positions: readonly Position[];
  kind: WaitingKind | null;
  what: string;
  changing: Position | null;
};

type Player = Pick<PlayerRow, "playerId" | "name" | "fullName" | "clubId" | "positions">;

export function rowOf({ playerId, name, fullName, clubId, positions }: Player, kind: WaitingKind | null = null, what = "", changing: Position | null = null): PlayerRow {
  return { key: [kind, playerId, changing].join(" "), playerId, name, fullName, clubId, positions, kind, what, changing };
}

/** Everyone waiting, a row for each thing that waits, kind by kind and by name in each. */
export function waitingRows({ newSignings, unplaced, waiting, flagged, removed, thresholds }: PositionsQueue): PlayerRow[] {
  return [
    ...newSignings.map((player) => rowOf(player, "newSigning", labelWords(player.label))),
    ...unplaced.map((player) => rowOf(player, "unplaced", setAreaWords)),
    ...waiting.map((player) => rowOf(player, "starts", proposedWords(player.proposals))),
    ...flagged.map((player) => rowOf(player, "flagged", flaggedWords(player.position, player.startsElsewhere, thresholds), player.position)),
    ...removed.map((player) => rowOf(player, "removed", removedWords(player.position, thresholds), player.position)),
  ];
}
