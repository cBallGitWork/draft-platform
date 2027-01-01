import type { MouseEvent, ReactNode } from "react";
import { TAKES_THE_TAP } from "./ShortFor";

// A table's row whose item opens in the panel beside it (the approved admin and Commissioner pictures).

/** On the one button that opens its row and, drawn over all of it, takes a press anywhere. */
export const OPENS_ROW = "opens-row after:absolute after:inset-0";
/** On such a button's row: its short words stand over the button, so each keeps its hover (S12.113),
 *  and a press on one is still a press on the button. Its classes go with the row's own. */
export const OPENED_BY_ITS_BUTTON = {
  ...TAKES_THE_TAP,
  onClick({ currentTarget, target }: MouseEvent<HTMLElement>) {
    const shortWord = (target as Element).closest("abbr");
    if (shortWord !== null && shortWord.closest("button") === null) currentTarget.querySelector<HTMLButtonElement>(".opens-row")?.click();
  },
};
export const OPENED_BY_ITS_BUTTON_CLASSES = "relative [&_abbr]:relative [&_abbr]:z-1";

/** One row, 28px on the desk, the picked one marked with the current one's bar (plate.md, Marks). */
export function PickRow({ picked, children }: { picked: boolean; children: ReactNode }) {
  return (
    <tr {...OPENED_BY_ITS_BUTTON} className={`${OPENED_BY_ITS_BUTTON_CLASSES} h-row border-b border-panel-rule${picked ? " bg-row-picked shadow-current-edge" : ""}`}>
      {children}
    </tr>
  );
}

/** What the row is about, as the button that opens it: a press anywhere on the row is a press on
 *  it. `label`, where its words alone don't say enough, starts with them (WCAG 2.5.3; S12.14). */
export function PickButton({ picked, label, onPick, children }: { picked: boolean; label?: string; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={picked} aria-label={label} onClick={onPick} className={`${OPENS_ROW} min-h-tap min-w-tap text-left align-middle font-semibold lg:min-h-0 lg:min-w-0`}>
      {children}
    </button>
  );
}
