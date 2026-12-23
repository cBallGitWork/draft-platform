import type { Position } from "../../../convex/positions/positionTables";
import { PositionChips } from "../../ui/PositionChip";
import { noPositionWords } from "./words";

/** A player's position chips, or the empty one while he has none (plate.md, Marks). */
export function HeldChips({ positions }: { positions: readonly Position[] }) {
  if (positions.length === 0) {
    return (
      <span className="inline-block min-w-chip border border-soft">
        &nbsp;<span className="sr-only">{noPositionWords}</span>
      </span>
    );
  }
  return (
    <span className="flex gap-1">
      <PositionChips positions={positions} />
    </span>
  );
}
