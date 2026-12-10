// The Guide in the preview (src/app/preview.ts): Claude's first draft (FIRST_GUIDE), its real titles
// and text, so the hover help on our own terms finds its entries (S23.11); Tactics lists the
// formation entries after its own, as the site does (S23.7). The search finds a word in that text.

import type { Id } from "../../convex/_generated/dataModel";
import { FIRST_GUIDE, TACTICS } from "../../convex/guide/firstEntries";
import { holdsAtWordStart, LISTED_FORMATIONS } from "../../convex/guide/formationEntries";
import type { EntryKey, GuideSeam, GuideSection } from "./seam";

const entryIdOf = (title: string) => `preview-${title}` as Id<"guideEntries">;

const texts = new Map(FIRST_GUIDE.flatMap(({ entries }) => entries.map(({ title, text }) => [entryIdOf(title), text] as const)));

const sections: GuideSection[] = FIRST_GUIDE.map(({ section, entries }, index) => ({
  sectionId: `preview-section-${index + 1}` as Id<"guideSections">,
  title: section,
  entries: [
    ...entries.map(({ title }) => ({ entryId: entryIdOf(title), title })),
    ...(section === TACTICS ? LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name })) : []),
  ],
}));

const textOf = (entry: EntryKey) =>
  "entryId" in entry
    ? (texts.get(entry.entryId) ?? null)
    : (LISTED_FORMATIONS.find(({ kind, name }) => kind === entry.formation.kind && name === entry.formation.name)?.text ?? null);

export const previewGuide: GuideSeam = {
  useSections: () => sections,
  useEntryText: textOf,
  useTextHits: (term) => ({
    entries: [...texts].filter(([, text]) => holdsAtWordStart(text, term)).map(([entryId]) => ({ entryId })),
    more: false,
  }),
};
