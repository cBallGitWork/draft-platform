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
}: {
  question: string;
  yes: string;
  no: string;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
  plain?: boolean;
}) {
  return (
    <>
      <p className="text-event">{question}</p>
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
