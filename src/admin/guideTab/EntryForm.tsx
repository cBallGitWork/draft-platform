import { useId, type FormEvent, type ReactNode } from "react";
import { GUIDE_TEXT_MAX, GUIDE_TITLE_MAX } from "../../../convex/guide/guideLimits";
import type { GuideSection } from "../../guide/seam";
import type { Changing } from "../../shared/useChange";
import { PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { guideEditWords as words } from "./words";

// The Guide tab's right-hand panel (docs/design/approved/admin, 1440-guide.png): an entry's Title,
// Section and Text, and Save, with what came of it under it.

/** The text box's height: a few paragraphs in view (S23.9). */
const TEXT_ROWS = 10;

/** A label on the left of its one box, as the picture's Title and Section. */
function SideField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <span className="grid grid-cols-3 items-center gap-2">
      <label htmlFor={id}>{label}</label>
      <span className="col-span-2 flex flex-col">{children}</span>
    </span>
  );
}

/** An entry's title and text as typed so far. */
export type EntryDraft = { title: string; text: string };

type FormProps = {
  heading: string;
  section: GuideSection;
  /** Held by the tab, so it outlives the form while another entry is open (#4168). */
  draft: EntryDraft;
  setDraft: (draft: EntryDraft) => void;
  /** A formation's or classic side's entry is titled by its name (S23.16). */
  titleFixed: boolean;
  save: (title: string, text: string) => unknown;
  change: Changing;
  /** Remove entry, beside Save, where the entry can go. */
  remove?: ReactNode;
};

/** An entry's title, section and text, saved together. The section is shown, not changed, here. */
export function EntryForm({ heading, section, draft, setDraft, titleFixed, save, change, remove }: FormProps) {
  const { title, text } = draft;
  const titleId = useId();
  const sectionId = useId();
  const textId = useId();
  const hintId = useId();
  function submit(event: FormEvent) {
    event.preventDefault();
    void save(title, text);
  }
  return (
    <Panel title={heading} aside={<span className="text-soft">{section.title}</span>}>
      <form onSubmit={submit} className={PANEL_BODY}>
        <SideField id={titleId} label={words.title}>
          <input id={titleId} required readOnly={titleFixed} maxLength={GUIDE_TITLE_MAX} value={title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="text-box" />
        </SideField>
        <SideField id={sectionId} label={words.section}>
          <input id={sectionId} readOnly value={section.title} className="text-box" />
        </SideField>
        <label htmlFor={textId}>{words.text}</label>
        <textarea
          id={textId}
          required
          maxLength={GUIDE_TEXT_MAX}
          rows={TEXT_ROWS}
          value={text}
          aria-describedby={hintId}
          onChange={(event) => setDraft({ ...draft, text: event.target.value })}
          className="text-box py-1"
        />
        <p id={hintId} className="text-soft">
          {words.textHint}
        </p>
        <span className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={change.busy} className="action">
            {words.save}
          </button>
          <span className="text-soft">{words.savedAtOnce}</span>
          {remove}
        </span>
        <Problem problem={change.problem} />
      </form>
    </Panel>
  );
}
