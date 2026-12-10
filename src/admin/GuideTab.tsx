import { useId, useState, type FormEvent, type ReactNode } from "react";
import { GUIDE_TEXT_MAX, GUIDE_TITLE_MAX } from "../../convex/guide/guideLimits";
import { keyOf, sameEntry } from "../guide/paths";
import type { EntryKey, GuideEdits, GuideSeam, GuideSection } from "../guide/seam";
import { emptyGuideWords, guideEditWords as words, loadingWords } from "../guide/words";
import { foldedGlyph, openGlyph } from "../shared/controls/words";
import { useChange, type Changing } from "../shared/useChange";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, PanelNote } from "../ui/Panel";
import { AdminHeader } from "./AdminHeader";

// The dashboard's Guide tab (spec/23 S23.13; docs/design/approved/admin, 1440-guide.png): the
// Guide's sections in the order managers see them down the left, each opening to its entries, and
// the open entry on the right, its text saved at once (S23.15).

type Entry = GuideSection["entries"][number];
/** An entry and the section it is in. */
type Place = { section: GuideSection; entry: Entry };

const placesIn = (sections: readonly GuideSection[]): Place[] => sections.flatMap((section) => section.entries.map((entry) => ({ section, entry })));

const ROW = "flex min-h-tap w-full items-center gap-2 border-t border-panel-rule px-3 text-left lg:min-h-row";
/** The text box's height: a few paragraphs in view (S23.9). */
const TEXT_ROWS = 10;

/** The Guide tab: the entry picked, else the first, open on the right. */
export function GuideTab({ seam }: { seam: GuideSeam }) {
  const sections = seam.useSections();
  const edits = seam.useEdits();
  const change = useChange();
  const [picked, pick] = useState<EntryKey | null>(null);
  const places = sections === undefined ? [] : placesIn(sections);
  const open = places.find(({ entry }) => picked !== null && sameEntry(keyOf(entry), picked)) ?? places[0];
  return (
    <div className={PAGE_STACK}>
      <AdminHeader problem={change.problem} />
      {sections === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <div className="grid items-start gap-2 lg:grid-cols-3">
          <Panel title={words.listTitle} aside={<span className="text-soft">{words.listAside}</span>} className="lg:col-span-2">
            {sections.length === 0 ? <PanelNote>{emptyGuideWords}</PanelNote> : <SectionList sections={sections} open={open} pick={pick} />}
          </Panel>
          {open !== undefined && <OpenEntry key={JSON.stringify(keyOf(open.entry))} place={open} seam={seam} edits={edits} change={change} />}
        </div>
      )}
    </div>
  );
}

/** A row that opens or folds what is under it, ▾ open and ▸ folded, with how many entries it holds
 *  and, on the right, a note. */
function Fold({ open, toggle, title, count, indent, note }: { open: boolean; toggle: () => void; title: string; count: number; indent: string; note?: string }) {
  return (
    <div className={`${ROW} ${indent}`}>
      <button type="button" aria-expanded={open} onClick={toggle} className="flex min-h-tap items-center gap-2 text-left lg:min-h-row">
        <span aria-hidden="true">{open ? openGlyph : foldedGlyph}</span>
        <span className="font-semibold">{title}</span>
        <span className="text-soft">{words.entries(count)}</span>
      </button>
      {note !== undefined && <span className="ml-auto text-soft">{note}</span>}
    </div>
  );
}

/** The sections, the open entry's unfolded; Tactics' formation and classic-side entries under a row
 *  each (S23.7). */
function SectionList({ sections, open, pick }: { sections: readonly GuideSection[]; open: Place | undefined; pick: (entry: EntryKey) => void }) {
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => {
    const folds = new Set<string>();
    if (open !== undefined) folds.add(open.section.sectionId);
    if (open !== undefined && "formation" in open.entry) folds.add(open.entry.formation.kind);
    return folds;
  });
  const toggle = (fold: string) => () =>
    setUnfolded((was) => {
      const next = new Set(was);
      if (!next.delete(fold)) next.add(fold);
      return next;
    });
  const entryRow = (entry: Entry, indent: string) => {
    const current = open !== undefined && sameEntry(keyOf(entry), keyOf(open.entry));
    return (
      <button
        key={JSON.stringify(keyOf(entry))}
        type="button"
        aria-pressed={current}
        onClick={() => pick(keyOf(entry))}
        className={`${ROW} ${indent}${current ? " bg-ground font-semibold shadow-current-edge" : ""}`}
      >
        {entry.title}
      </button>
    );
  };
  const formationFold = (section: GuideSection, kind: "preset" | "classic", title: string): ReactNode => {
    const entries = section.entries.filter((entry) => "formation" in entry && entry.formation.kind === kind);
    if (entries.length === 0) return null;
    return (
      <div key={kind}>
        <Fold open={unfolded.has(kind)} toggle={toggle(kind)} title={title} count={entries.length} indent="pl-8" note={words.followsFormations} />
        {unfolded.has(kind) && entries.map((entry) => entryRow(entry, "pl-14"))}
      </div>
    );
  };
  return (
    <div>
      {sections.map((section) => (
        <div key={section.sectionId}>
          <Fold open={unfolded.has(section.sectionId)} toggle={toggle(section.sectionId)} title={section.title} count={section.entries.length} indent="" />
          {unfolded.has(section.sectionId) && (
            <>
              {section.entries.filter((entry) => "entryId" in entry).map((entry) => entryRow(entry, "pl-8"))}
              {formationFold(section, "preset", words.presets)}
              {formationFold(section, "classic", words.classics)}
            </>
          )}
        </div>
      ))}
    </div>
  );
}

type OpenProps = { place: Place; seam: GuideSeam; edits: GuideEdits; change: Changing };

/** The open entry, once its text has loaded (the list carries titles alone, #2779). */
function OpenEntry(props: OpenProps) {
  const text = props.seam.useEntryText(keyOf(props.place.entry));
  if (text === undefined) return <Loading>{loadingWords}</Loading>;
  // Null: the entry has just gone, and the list follows.
  return text === null ? null : <EntryForm {...props} held={text} />;
}

/** A label on the left of its one box, as the picture's Title and Section. */
function SideField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <span className="grid grid-cols-3 items-center gap-2">
      <label htmlFor={id}>{label}</label>
      <span className="col-span-2 flex flex-col">{children}</span>
    </span>
  );
}

/** Its title, section and text, saved together. A formation's or classic side's entry is titled by
 *  its name, so only its text is edited (S23.16). The section is shown, not changed, here. */
function EntryForm({ place: { section, entry }, edits, change, held }: OpenProps & { held: string }) {
  const [title, setTitle] = useState(entry.title);
  const [text, setText] = useState(held);
  const titleId = useId();
  const sectionId = useId();
  const textId = useId();
  const hintId = useId();
  function save(event: FormEvent) {
    event.preventDefault();
    void change.run(() => ("entryId" in entry ? edits.editEntry(entry.entryId, title, text) : edits.editFormationEntry(entry.formation, text)));
  }
  return (
    <Panel title={entry.title} aside={<span className="text-soft">{section.title}</span>}>
      <form onSubmit={save} className={PANEL_BODY}>
        <SideField id={titleId} label={words.title}>
          <input
            id={titleId}
            required
            readOnly={"formation" in entry}
            maxLength={GUIDE_TITLE_MAX}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="text-box"
          />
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
          onChange={(event) => setText(event.target.value)}
          className="text-box py-1"
        />
        <p id={hintId} className="text-soft">
          {words.textHint}
        </p>
        <span className="flex items-center gap-3">
          <button type="submit" disabled={change.busy} className="action">
            {words.save}
          </button>
          <span className="text-soft">{words.savedAtOnce}</span>
        </span>
      </form>
    </Panel>
  );
}
