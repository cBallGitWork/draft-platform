import { useId } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { ScreenTeam } from "./seam";
import { PANEL_LIST_ROW } from "../ui/Panel";
import { noteLabel, NOTE_MOST, noteTooLongWords, partnerLabel } from "./words";

// The New offer tab's two controls besides its ticks (docs/design/approved/trades/1440-new.png):
// the team to trade with, in Their squad's plate, and the offer's one-line note.

/** The team to trade with, and its squad's count beside it; locked on a counter, and not drawn on
 *  one whose team can't trade now. With none chosen it reads empty, so any team can be picked. A
 *  flat box with its ▾ at the title bar's height on the desk, so Their squad's plate is as tall as
 *  Your squad's and both tables start on one line; a phone keeps the tap size. */
export function PartnerPicker({
  partners,
  partnerId,
  choose,
  locked,
  count,
}: {
  partners: readonly ScreenTeam[];
  partnerId: Id<"teams"> | null;
  choose: (teamId: Id<"teams">) => void;
  locked: boolean;
  count: string | null;
}) {
  if (partners.length === 0 || (locked && partnerId === null)) return undefined;
  return (
    <span className="flex items-center gap-3">
      <select
        aria-label={partnerLabel}
        value={partnerId ?? ""}
        disabled={locked}
        onChange={(event) => {
          const team = partners.find(
            ({ teamId }) => teamId === event.target.value,
          );
          if (team !== undefined) choose(team.teamId);
        }}
        className="text-box font-semibold lg:min-h-bar-control lg:w-partner-picker"
      >
        {partnerId === null && <option value="" disabled />}
        {partners.map((team) => (
          <option key={team.teamId} value={team.teamId}>
            {team.teamName}
          </option>
        ))}
      </select>
      {count !== null && <span className="text-soft">{count}</span>}
    </span>
  );
}

/** Whether the note is short enough to send, measured trimmed, as the server measures it. */
export const noteFits = (note: string) => note.trim().length <= NOTE_MOST;

/** The offer's one-line note. It keeps all that is typed or pasted, and says so by the box once it
 *  is too long to send, rather than cutting it without a word (#4515). */
export function NoteBox({
  note,
  setNote,
}: {
  note: string;
  setNote: (note: string) => void;
}) {
  const id = useId();
  const tooLongId = useId();
  const fits = noteFits(note);
  return (
    <div className={PANEL_LIST_ROW}>
      <label htmlFor={id} className="text-soft">
        {noteLabel}
      </label>
      <input
        id={id}
        type="text"
        value={note}
        aria-describedby={fits ? undefined : tooLongId}
        onChange={(event) => setNote(event.target.value)}
        className="text-box"
      />
      {!fits && (
        <p id={tooLongId} className="text-muted">
          {noteTooLongWords}
        </p>
      )}
    </div>
  );
}
