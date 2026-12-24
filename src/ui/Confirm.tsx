import type { ReactNode } from "react";

/** Moves the keyboard to the question when the button that asked it has gone, so it isn't left at the
 *  top of the page and a screen reader reads the question out. */
function focusIfLost(question: HTMLElement | null) {
  if (document.activeElement === document.body) question?.focus();
}

/** A confirm: the question, then yes (disabled while `busy`) and no. The caller lays it out. Yes is
 *  the danger action for a step that deletes or removes, and the action with `plain` for one that
 *  deletes nothing (Run waivers now, docs/design/approved/commissioner-gameweeks). */
export function Confirm({
  question,
  yes,
  no,
  busy,
  onYes,
  onNo,
  plain = false,
  note,
}: {
  question: string;
  /** A line between the question and its answers. */
  note?: ReactNode;
  yes: string;
  no: string;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
  plain?: boolean;
}) {
  return (
    <>
      <p ref={focusIfLost} tabIndex={-1} className="text-event">{question}</p>
      {note}
      <span className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={onYes} className={plain ? "action" : "danger-action"}>
          {yes}
        </button>
        <button type="button" onClick={onNo} className="secondary-action">
          {no}
        </button>
      </span>
    </>
  );
}
