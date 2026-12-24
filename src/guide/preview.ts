// The Guide in the preview (src/app/preview.ts): Claude's first draft (convex/guide/firstEntries.ts)
// as the migration loads it, Tactics listing the formation entries after its own, so each term's
// hover help finds its entry here too (S23.11); the search finds a word in the drafted text.

import type { Id } from "../../convex/_generated/dataModel";
import { FIRST_GUIDE, TACTICS } from "../../convex/guide/firstEntries";
import { holdsAtWordStart, LISTED_FORMATIONS } from "../../convex/guide/formationEntries";
import { previewSays } from "../shared/preview";
import type { EntryKey, GuideSeam, GuideSection } from "./seam";

const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries);
const idOf = (index: number) => `preview-entry-${index}` as Id<"guideEntries">;
const texts = new Map(drafted.map(({ text }, index) => [idOf(index), text]));

let next = 0;
const sections: readonly GuideSection[] = FIRST_GUIDE.map(({ section, entries }, number) => ({
  sectionId: `preview-section-${number + 1}` as Id<"guideSections">,
  title: section,
  entries: [
    ...entries.map(({ title, term }) => ({ entryId: idOf(next++), title, term })),
    ...(section === TACTICS ? LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name })) : []),
  ],
}));

const textOf = (entry: EntryKey | null) =>
  entry === null
    ? null
    : "entryId" in entry
    ? (texts.get(entry.entryId) ?? null)
    : (LISTED_FORMATIONS.find(({ kind, name }) => kind === entry.formation.kind && name === entry.formation.name)?.text ?? null);

const nothingSaved = previewSays("nothing was saved");
const edits = {
  editEntry: nothingSaved,
  editFormationEntry: nothingSaved,
  addEntry: nothingSaved,
  removeEntry: nothingSaved,
  moveEntry: nothingSaved,
  moveFormationEntry: nothingSaved,
  moveFormationBlock: nothingSaved,
  addSection: nothingSaved,
  renameSection: nothingSaved,
  removeSection: nothingSaved,
  moveSection: nothingSaved,
};

export const previewGuide: GuideSeam = {
  useSections: () => sections,
  useEntryText: textOf,
  useTextHits: (term) => ({
    entries: [...texts].filter(([, text]) => holdsAtWordStart(text, term)).map(([entryId]) => ({ entryId })),
    more: false,
  }),
  useEdits: () => edits,
};
