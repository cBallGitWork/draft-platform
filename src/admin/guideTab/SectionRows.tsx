import { useId, useState, type FormEvent, type ReactNode } from "react";
import { GUIDE_TITLE_MAX } from "../../../convex/guide/guideLimits";
import type { GuideEdits, GuideSection } from "../../guide/seam";
import { cancelWords, foldedGlyph, openGlyph } from "../../shared/controls/words";
import { useChange, type Changing } from "../../shared/useChange";
import { MOVE_ACTION, Problem } from "../../ui/Panel";
import { guideEditWords as words } from "./words";

// The Guide tab's rows down the left (docs/design/approved/admin, 1440-guide.png): a row that folds,
// Up and Down, and a section's own buttons, Rename and Remove section, and Add a section at the
// foot (S23.13, S23.14, S23.17).

// It wraps, so a section's buttons and note drop under its name on a phone rather than run off it.
export const ROW = "flex min-h-tap w-full flex-wrap items-center gap-2 border-t border-panel-rule px-3 text-left lg:min-h-row";

export type Editing = { edits: GuideEdits; change: Changing };

/** A row that opens or folds what is under it, ▾ open and ▸ folded, with how many entries it holds
 *  and, on the right, its buttons then a note. */
export function Fold({
  open,
  toggle,
  title,
  count,
  indent,
  note,
  children,
}: {
  open: boolean;
  toggle: () => void;
  title: string;
  count: number;
  indent: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${ROW} ${indent}`}>
      <button type="button" aria-expanded={open} onClick={toggle} className="flex min-h-tap items-center gap-2 text-left lg:min-h-row">
        <span aria-hidden="true">{open ? openGlyph : foldedGlyph}</span>
        <span className="font-semibold">{title}</span>
        <span className="text-soft">{words.entries(count)}</span>
      </button>
      <span className="ml-auto flex flex-wrap items-center gap-1">
        {children}
        {note !== undefined && <span className="ml-2 text-soft lg:ml-15">{note}</span>}
      </span>
    </div>
  );
}

/** Up and Down on a row named `title`, the end one's greyed: `move` gets -1 or 1. */
export function UpDown({ title, first, last, move, busy }: { title: string; first: boolean; last: boolean; move: (by: -1 | 1) => void; busy: boolean }) {
  const button = (label: string, shown: string, end: boolean, by: -1 | 1) => (
    <button type="button" aria-label={label} disabled={busy || end} onClick={() => move(by)} className={MOVE_ACTION}>
      {shown}
    </button>
  );
  return (
    <>
      {button(words.moveUpLabel(title), words.up, first, -1)}
      {button(words.moveDownLabel(title), words.down, last, 1)}
    </>
  );
}

/** A section's row: Up and Down, Rename, which names it in place, and Remove section only once it
 *  is empty, else why it stays (S23.13, S23.14, S23.17). */
export function SectionRow({ section, at, count, open, toggle, edits, change }: { section: GuideSection; at: number; count: number; open: boolean; toggle: () => void } & Editing) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(section.title);
  const nameId = useId();
  if (renaming) {
    const rename = async (event: FormEvent) => {
      event.preventDefault();
      if (await change.run(() => edits.renameSection(section.sectionId, name))) setRenaming(false);
    };
    return (
      <form onSubmit={(event) => void rename(event)} className={ROW}>
        <label htmlFor={nameId} className="sr-only">
          {words.sectionName(section.title)}
        </label>
        <input id={nameId} required autoFocus maxLength={GUIDE_TITLE_MAX} value={name} onChange={(event) => setName(event.target.value)} className="text-box min-w-0 flex-1" />
        <button type="submit" disabled={change.busy} className={MOVE_ACTION}>
          {words.save}
        </button>
        <button type="button" onClick={() => setRenaming(false)} className={MOVE_ACTION}>
          {cancelWords}
        </button>
      </form>
    );
  }
  // Tactics holds the formation entries, so never goes; any other section goes once empty.
  const holdsFormations = section.entries.some((entry) => "formation" in entry);
  const note = holdsFormations ? words.holdsFormations : section.entries.length > 0 ? words.notEmpty : undefined;
  return (
    <Fold open={open} toggle={toggle} title={section.title} count={section.entries.length} indent="" note={note}>
      <UpDown
        title={section.title}
        first={at === 0}
        last={at === count - 1}
        move={(by) => void change.run(() => edits.moveSection(section.sectionId, at + by))}
        busy={change.busy}
      />
      <button
        type="button"
        aria-label={words.renameLabel(section.title)}
        onClick={() => {
          setName(section.title);
          setRenaming(true);
        }}
        className={MOVE_ACTION}
      >
        {words.rename}
      </button>
      {note === undefined && (
        <button
          type="button"
          aria-label={words.removeSectionLabel(section.title)}
          disabled={change.busy}
          onClick={() => void change.run(() => edits.removeSection(section.sectionId))}
          className={MOVE_ACTION}
        >
          {words.removeSection}
        </button>
      )}
    </Fold>
  );
}

/** "New section's name" and Add a section, at the foot of the list (S23.13). */
export function NewSection({ edits }: { edits: GuideEdits }) {
  const change = useChange();
  const [name, setName] = useState("");
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await change.run(() => edits.addSection(name))) setName("");
  };
  return (
    <form onSubmit={(event) => void add(event)} className="flex flex-wrap items-center gap-2 border-t border-panel-rule p-3">
      <input
        aria-label={words.newSectionName}
        placeholder={words.newSectionName}
        required
        maxLength={GUIDE_TITLE_MAX}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="text-box w-72 max-w-full"
      />
      <button type="submit" disabled={change.busy} className="secondary-action">
        {words.addSection}
      </button>
      <Problem problem={change.problem} />
    </form>
  );
}
