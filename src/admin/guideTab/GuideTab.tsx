import { useState, type ReactNode } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { keyOf, sameEntry } from "../../guide/paths";
import type { EntryKey, GuideEdits, GuideSeam, GuideSection } from "../../guide/seam";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Loading, MOVE_ACTION, PAGE_STACK, Panel, PanelNote, Problem } from "../../ui/Panel";
import { EntryForm } from "./EntryForm";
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
          {addingTo !== undefined && <NewEntry key={addingTo.sectionId} section={addingTo} edits={edits} done={() => setAdding(null)} />}
          {open !== undefined && <OpenEntry key={JSON.stringify(keyOf(open.entry))} place={open} seam={seam} edits={edits} />}
        </div>
      )}
    </div>
  );
}

/** Up and Down on an entry among the rows shown with it. `among` is the list the server places it
 *  in: the section's added entries, or Tactics' formation entries (S23.16). */
function MoveButtons({ entry, shownWith, among, section, edits, change }: { entry: Entry; shownWith: readonly Entry[]; among: readonly Entry[]; section: GuideSection } & Editing) {
  const at = shownWith.indexOf(entry);
  // Before or after its neighbour: the neighbour's place once the entry is lifted out is its own.
  const move = (by: -1 | 1) => {
    const place = among.indexOf(shownWith[at + by]);
    void change.run(() => ("entryId" in entry ? edits.moveEntry(entry.entryId, section.sectionId, place) : edits.moveFormationEntry(entry.formation, place)));
  };
  return (
    <span className="ml-auto flex gap-1">
      <UpDown title={entry.title} first={at === 0} last={at === shownWith.length - 1} move={move} busy={change.busy} />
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
  const entryRow = (section: GuideSection, entry: Entry, shownWith: readonly Entry[], among: readonly Entry[], indent: string) => {
    const current = open !== undefined && sameEntry(keyOf(entry), keyOf(open.entry));
    return (
      // On the phone the title takes its own line, its moves under it, so none is squeezed under the tap size.
      <div key={JSON.stringify(keyOf(entry))} className={`${ROW} flex-wrap lg:flex-nowrap ${indent}${current ? " bg-ground font-semibold shadow-current-edge" : ""}`}>
        <button type="button" aria-pressed={current} onClick={() => pick(keyOf(entry))} className="flex min-h-tap w-full items-center text-left lg:min-h-row lg:w-auto lg:flex-1">
          {entry.title}
        </button>
        <MoveButtons entry={entry} shownWith={shownWith} among={among} section={section} {...editing} />
        {"entryId" in entry && <MoveTo entryId={entry.entryId} title={entry.title} from={section} sections={sections} {...editing} />}
      </div>
    );
  };
  const formationFold = (section: GuideSection, formations: readonly Entry[], kind: "preset" | "classic", title: string): ReactNode => {
    const entries = formations.filter((entry) => "formation" in entry && entry.formation.kind === kind);
    if (entries.length === 0) return null;
    return (
      <div key={kind}>
        <Fold open={unfolded.has(kind)} toggle={toggle(kind)} title={title} count={entries.length} indent="pl-8" note={words.followsFormations} />
        {unfolded.has(kind) && entries.map((entry) => entryRow(section, entry, entries, formations, "pl-14"))}
      </div>
    );
  };
  return (
    <div>
      {sections.map((section, at) => {
        // The list's two shapes: the admin's own entries, then Tactics' formation entries (S23.16).
        const added = section.entries.filter((entry) => "entryId" in entry);
        const formations = section.entries.filter((entry) => "formation" in entry);
        return (
          <div key={section.sectionId}>
            <SectionRow section={section} at={at} count={sections.length} open={unfolded.has(section.sectionId)} toggle={toggle(section.sectionId)} {...editing} />
            {unfolded.has(section.sectionId) && (
              <>
                {added.map((entry) => entryRow(section, entry, added, added, "pl-8"))}
                {formationFold(section, formations, "preset", words.presets)}
                {formationFold(section, formations, "classic", words.classics)}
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

type OpenProps = { place: Place; seam: GuideSeam; edits: GuideEdits };

/** The open entry, once its text has loaded (the list carries titles alone, #2779). A formation's or
 *  classic side's entry is titled by its name, so only its text is edited, and it can't be removed
 *  (S23.16). */
function OpenEntry({ place: { section, entry }, seam, edits }: OpenProps) {
  const change = useChange();
  const text = seam.useEntryText(keyOf(entry));
  if (text === undefined) return <Loading>{words.loading}</Loading>;
  // Null: the entry has just gone, and the list follows.
  if (text === null) return null;
  const save = (title: string, newText: string) =>
    change.run(() => ("entryId" in entry ? edits.editEntry(entry.entryId, title, newText) : edits.editFormationEntry(entry.formation, newText)));
  return (
    <EntryForm
      heading={entry.title}
      section={section}
      heldTitle={entry.title}
      titleFixed={"formation" in entry}
      heldText={text}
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
function NewEntry({ section, edits, done }: { section: GuideSection; edits: GuideEdits; done: () => void }) {
  const change = useChange();
  async function save(title: string, text: string) {
    if (await change.run(() => edits.addEntry(section.sectionId, title, text))) done();
  }
  return <EntryForm heading={words.newEntry} section={section} heldTitle="" titleFixed={false} heldText="" save={save} change={change} />;
}
