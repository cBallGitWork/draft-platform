// What a starter's block on the pitch says of his role (spec/05 What the pitch shows): one read, so
// the pitch draws from it and tests can poke it. His slot's position picks the area's colour, and
// the role he plays gives its short name, never its code (#2649).

import { positionOfSlot, slotLabelOf, type Cell, type SlotLabel, type SlotPosition } from "../../../../convex/lineup/pitch";
import { roleIn } from "../../../../convex/lineup/roles";

export interface PitchChip {
  /** The position his slot stands for, whose area colours the chip. */
  position: SlotPosition;
  /** His name plate's label: SS for the support-striker role, else the position (spec/06 `S06.10`). */
  slotLabel: SlotLabel;
  /** The role's short name ("No. 10"), and its full name for the hover and screen readers. */
  shortName: string;
  roleName: string;
}

/** A starter's chip: `cell` and `role` are where he stands and the role he was given. */
export function pitchChipOf(cell: Cell, role: string | undefined): PitchChip {
  const played = roleIn(cell, role);
  return { position: positionOfSlot(cell), slotLabel: slotLabelOf(cell, played.key), shortName: played.shortName, roleName: played.name };
}
