// What a starter's block on the pitch says of where he stands (spec/05 What the pitch shows): one
// read, so the pitch draws from it and tests can poke it. His slot gives his name plate's label, and
// the role he plays its name, for screen readers: the pitch itself draws his next match in its
// place (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it").

import { isOutOfPosition, positionOfSlot, slotLabelOf, type Cell, type SlotLabel } from "../../../../convex/lineup/pitch";
import { roleIn } from "../../../../convex/lineup/roles";
import type { Position } from "../../../../convex/positions/positionTables";

export interface PitchChip {
  /** His name plate's label: SS for the support-striker role, else the position (spec/06 `S06.10`). */
  slotLabel: SlotLabel;
  /** The role he plays; null where he stands out of position, so he takes none and the block says so
   *  (`S05.104`). */
  roleName: string | null;
}

/** A starter's chip: `cell` and `role` are where he stands and the role he was given, and
 *  `positions` his own. */
export function pitchChipOf(cell: Cell, role: string | undefined, positions: readonly Position[]): PitchChip {
  if (isOutOfPosition(positions, cell)) return { slotLabel: positionOfSlot(cell), roleName: null };
  const played = roleIn(cell, role);
  return { slotLabel: slotLabelOf(cell, played.key), roleName: played.name };
}
