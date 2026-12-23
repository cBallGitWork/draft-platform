import type { ReactNode } from "react";

// A table's row whose item opens in the panel beside it (the approved Commissioner pictures).
// Admin's own, src/admin/PickRow.tsx, is this one's twin until its tabs read it from here.

/** One row, 28px on the desk, the picked one marked with the current one's bar (plate.md, Marks). */
export function PickRow({ picked, children }: { picked: boolean; children: ReactNode }) {
  return <tr className={`relative h-row border-b border-panel-rule${picked ? " bg-name-plate shadow-current-edge" : ""}`}>{children}</tr>;
}

/** What the row is about, as the button that opens it: a press anywhere on the row is a press on it. */
export function PickButton({ picked, onPick, children }: { picked: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={picked} onClick={onPick} className="min-h-tap min-w-tap text-left align-middle font-semibold after:absolute after:inset-0 lg:min-h-0 lg:min-w-0">
      {children}
    </button>
  );
}
