import { useState, type ReactNode } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { keyOf, rowsOf, sameEntry, type Block, type FormationEntry, type Row } from "../../guide/paths";
import type { EntryKey, GuideEdits, GuideSeam, GuideSection } from "../../guide/seam";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Loading, MOVE_ACTION, PAGE_STACK, Panel, PanelNote, Problem } from "../../ui/Panel";
import { EntryForm, type EntryDraft } from "./EntryForm";
import { Fold, NewSection, ROW, SectionRow, UpDown, type Editing } from "./SectionRows";
import { guideEditWords as words } from "./words";

// The dashboard's Guide tab (spec/23 S23.13; docs/design/approved/admin, 1440-guide.png): the
// Guide's sections in the order managers see them down the left, each opening to its entries, which
// move up and down, and the open entry on the right, its text saved at once (S23.15), or a new
// entry being written. The sections move, are renamed and added, and go once empty (SectionRows).

type Entry = GuideSection["entries"][number];
/** An entry and the section it is in. */
type Place = { section: GuideSection; entry: Entry };

const placesIn = (sections: readonly GuideSection[]): Place[] => sections.flatMap((section) => section.entries.map((entry) => ({ section, entry })));

/** Which form a draft is typed in: an entry's own, or a section's new entry. */
const openForm = ({ entry }: Place) => JSON.stringify(keyOf(entry));
const newForm = (section: GuideSection) => `new:${section.sectionId}`;
/** Keeps a form's draft, or drops it with null. */
type Keep = (form: string, draft: EntryDraft | null) => void;
type Kept = { draft: EntryDraft | undefined; keep: Keep };

/** The Guide tab: a new entry being written, else the entry picked, else the first, open on the
 *  right. */
export function GuideTab({ seam }: { seam: GuideSeam }) {
  const sections = seam.useSections();
  const edits = seam.useEdits();
  const change = useChange();
  const [picked, setPicked] = useState<EntryKey | null>(null);
  const [adding, setAdding] = useState<Id<"guideSections"> | null>(null);
  const places = sections === undefined ? [] : placesIn(sections);
  // From the list, so a new entry follows its section's name, and goes if the section is removed.
  const addingTo = sections?.find((section) => section.sectionId === adding);
  const open = addingTo !== undefined ? undefined : (places.find(({ entry }) => picked !== null && sameEntry(keyOf(entry), picked)) ?? places[0]);
  const pick = (entry: EntryKey) => {
    setAdding(null);
    setPicked(entry);
  };
  // What is typed in each form, kept here so opening another entry loses nothing (#4168, as Mail's
  // letter, #4147); a form's goes once it saves.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, EntryDraft>>(new Map());
  const keep: Keep = (form, draft) =>
    setDrafts((was) => {
      const next = new Map(was);
      if (draft === null) next.delete(form);
      else next.set(form, draft);
      return next;
    });
  return (
    <div className={PAGE_STACK}>
      {sections === undefined ? (
        <Loading>{words.loading}</Loading>
      ) : (
        <div className="grid items-start gap-2 lg:grid-cols-3">
          <Panel title={words.listTitle} className="lg:col-span-2">
            <Problem problem={change.problem} />
            {sections.length === 0 ? (
              <PanelNote>{words.empty}</PanelNote>
            ) : (
              <SectionList sections={sections} open={open} pick={pick} add={setAdding} edits={edits} change={change} />
            )}
            <NewSection edits={edits} />
          </Panel>
          {addingTo !== undefined && (
            <NewEntry key={addingTo.sectionId} section={addingTo} edits={edits} done={() => setAdding(null)} draft={drafts.get(newForm(addingTo))} keep={keep} />
          )}
          {open !== undefined && <OpenEntry key={openForm(open)} place={open} seam={seam} edits={edits} draft={drafts.get(openForm(open))} keep={keep} />}
        </div>
      )}
    </div>
  );
}

/** Up and Down on the row at `at` among `count`, wrapped to sit on the row's right. */
function Moves({ title, at, count, move, busy }: { title: string; at: number; count: number; move: (by: -1 | 1) => void; busy: boolean }) {
  return (
    <span className="ml-auto flex gap-1">
      <UpDown title={title} first={at === 0} last={at === count - 1} move={move} busy={busy} />
    </span>
  );
}

/** Move to on an added entry: the other sections, choosing one puts the entry at its foot (S23.17).
 *  A formation's or classic side's entry has none (S23.16). */
function MoveTo({ entryId, title, from, sections, edits, change }: { entryId: Id<"guideEntries">; title: string; from: GuideSection; sections: readonly GuideSection[] } & Editing) {
  const move = (to: GuideSection) => {
    const place = to.entries.filter((each) => "entryId" in each).length;
    void change.run(() => edits.moveEntry(entryId, to.sectionId, place));
  };
  const others = sections.filter((each) => each.sectionId !== from.sectionId);
  return (
    <select
      aria-label={words.moveToLabel(title)}
      value=""
      disabled={change.busy || others.length === 0}
      onChange={(event) => {
        const to = others.find((each) => each.sectionId === event.target.value);
        if (to !== undefined) move(to);
      }}
      className={MOVE_ACTION}
    >
      <option value="">{words.moveTo}</option>
      {others.map((each) => (
        <option key={each.sectionId} value={each.sectionId}>
          {each.title}
        </option>
      ))}
    </select>
  );
}

/** The sections, the open entry's unfolded; Tactics' formation and classic-side entries under a row
 *  each (S23.7); "+ Add an entry" at the foot of each open section. */
function SectionList({
  sections,
  open,
  pick,
  add,
  ...editing
}: { sections: readonly GuideSection[]; open: Place | undefined; pick: (entry: EntryKey) => void; add: (section: Id<"guideSections">) => void } & Editing) {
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
  const { edits, change } = editing;
  const entryRow = (section: GuideSection, entry: Entry, moves: ReactNode, indent: string) => {
    const current = open !== undefined && sameEntry(keyOf(entry), keyOf(open.entry));
    return (
      // On the phone the title takes its own line, its moves under it, so none is squeezed under the tap size.
      <div key={JSON.stringify(keyOf(entry))} className={`${ROW} flex-wrap lg:flex-nowrap ${indent}${current ? " bg-ground font-semibold shadow-current-edge" : ""}`}>
        <button type="button" aria-pressed={current} onClick={() => pick(keyOf(entry))} className="flex min-h-tap w-full items-center text-left lg:min-h-row lg:w-auto lg:flex-1">
          {entry.title}
        </button>
        {moves}
        {"entryId" in entry && <MoveTo entryId={entry.entryId} title={entry.title} from={section} sections={sections} {...editing} />}
      </div>
    );
  };
  // Up and Down on a section's row: past an own entry, or a block moving the other way, so the
  // server places blocks alone among Tactics' rows (#3395).
  const moveRow = (section: GuideSection, rows: readonly Row[], at: number) => (by: -1 | 1) => {
    const row = rows[at];
    const next = rows[at + by];
    const own = rows.flatMap((each) => ("entry" in each ? [each.entry] : []));
    void change.run(() =>
      "kind" in row
        ? edits.moveFormationBlock(row.kind, at + by)
        : "kind" in next
          ? edits.moveFormationBlock(next.kind, at)
          : edits.moveEntry(row.entry.entryId, section.sectionId, own.indexOf(next.entry)),
    );
  };
  // A formation's entry moves inside its block (S23.16, S23.21).
  const formationMoves = (block: readonly FormationEntry[], at: number) => (
    <Moves title={block[at].title} at={at} count={block.length} move={(by) => void change.run(() => edits.moveFormationEntry(block[at].formation, at + by))} busy={change.busy} />
  );
  const blockRow = (section: GuideSection, rows: readonly Row[], at: number, block: Block): ReactNode => {
    const title = block.kind === "preset" ? words.presets : words.classics;
    return (
      <div key={block.kind}>
        <Fold open={unfolded.has(block.kind)} toggle={toggle(block.kind)} title={title} count={block.entries.length} indent="pl-8" note={words.followsFormations}>
          <UpDown title={title} first={at === 0} last={at === rows.length - 1} move={moveRow(section, rows, at)} busy={change.busy} />
        </Fold>
        {unfolded.has(block.kind) && block.entries.map((entry, place) => entryRow(section, entry, formationMoves(block.entries, place), "pl-14"))}
      </div>
    );
  };
  return (
    <div>
      {sections.map((section, at) => {
        const rows = rowsOf(section.entries);
        return (
          <div key={section.sectionId}>
            <SectionRow section={section} at={at} count={sections.length} open={unfolded.has(section.sectionId)} toggle={toggle(section.sectionId)} {...editing} />
            {unfolded.has(section.sectionId) && (
              <>
                {rows.map((row, place) =>
                  "kind" in row
                    ? blockRow(section, rows, place, row)
                    : entryRow(section, row.entry, <Moves title={row.entry.title} at={place} count={rows.length} move={moveRow(section, rows, place)} busy={change.busy} />, "pl-8"),
                )}
                <button type="button" onClick={() => add(section.sectionId)} className={`${ROW} pl-8 font-semibold`}>
                  {words.addEntry(section.title)}
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

type OpenProps = { place: Place; seam: GuideSeam; edits: GuideEdits } & Kept;

/** The open entry, once its text has loaded (the list carries titles alone, #2779). A formation's or
 *  classic side's entry is titled by its name, so only its text is edited, and it can't be removed
 *  (S23.16). */
function OpenEntry({ place, seam, edits, draft, keep }: OpenProps) {
  const { section, entry } = place;
  const change = useChange();
  const text = seam.useEntryText(keyOf(entry));
  if (text === undefined) return <Loading>{words.loading}</Loading>;
  // Null: the entry has just gone, and the list follows.
  if (text === null) return null;
  const form = openForm(place);
  async function save(title: string, newText: string) {
    if (await change.run(() => ("entryId" in entry ? edits.editEntry(entry.entryId, title, newText) : edits.editFormationEntry(entry.formation, newText)))) keep(form, null);
  }
  return (
    <EntryForm
      heading={entry.title}
      section={section}
      draft={draft ?? { title: entry.title, text }}
      setDraft={(typed) => keep(form, typed)}
      titleFixed={"formation" in entry}
      save={save}
      change={change}
      remove={
        "entryId" in entry && (
          <ConfirmButton
            label={words.removeEntry}
            asked={words.removeEntryAsked(entry.title)}
            disabled={change.busy}
            onYes={() => void change.run(() => edits.removeEntry(entry.entryId))}
            className="secondary-action ml-auto"
          />
        )
      }
    />
  );
}

/** A new entry for the section, written on the right and added at its foot (S23.13). */
function NewEntry({ section, edits, done, draft, keep }: { section: GuideSection; edits: GuideEdits; done: () => void } & Kept) {
  const change = useChange();
  const form = newForm(section);
  async function save(title: string, text: string) {
    if (!(await change.run(() => edits.addEntry(section.sectionId, title, text)))) return;
    keep(form, null);
    done();
  }
  return (
    <EntryForm
      heading={words.newEntry}
      section={section}
      draft={draft ?? { title: "", text: "" }}
      setDraft={(typed) => keep(form, typed)}
      titleFixed={false}
      save={save}
      change={change}
    />
  );
}
