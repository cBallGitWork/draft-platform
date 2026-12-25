// The Guide's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import { keyOf, sameEntry } from "../../../src/guide/paths";
import type { EntryKey, GuideEdits, GuideSeam, GuideSection, TextHits } from "../../../src/guide/seam";

/** What the fake server holds: the sections, each entry's text by its title, and what a search of
 *  the text finds; `loading` keeps the sections on their way. An empty Guide unless a test says. */
export type GuideData = {
  sections?: readonly GuideSection[];
  texts?: Readonly<Record<string, string>>;
  textHits?: (term: string) => TextHits;
  loading?: boolean;
};

const titleOf = (sections: readonly GuideSection[], key: EntryKey) =>
  sections
    .flatMap((section) => section.entries)
    .find((entry) => sameEntry(keyOf(entry), key))?.title;

export function fakeGuide({ sections = [], texts = {}, textHits = () => ({ entries: [], more: false }), loading = false }: GuideData = {}) {
  // Every edit is saved, unless a test says otherwise.
  const edits = {
    editEntry: vi.fn<GuideEdits["editEntry"]>(async () => null),
    editFormationEntry: vi.fn<GuideEdits["editFormationEntry"]>(async () => null),
    addEntry: vi.fn<GuideEdits["addEntry"]>(async () => null),
    removeEntry: vi.fn<GuideEdits["removeEntry"]>(async () => null),
    moveEntry: vi.fn<GuideEdits["moveEntry"]>(async () => null),
    moveFormationEntry: vi.fn<GuideEdits["moveFormationEntry"]>(async () => null),
    moveFormationBlock: vi.fn<GuideEdits["moveFormationBlock"]>(async () => null),
    addSection: vi.fn<GuideEdits["addSection"]>(async () => null),
    renameSection: vi.fn<GuideEdits["renameSection"]>(async () => null),
    removeSection: vi.fn<GuideEdits["removeSection"]>(async () => null),
    moveSection: vi.fn<GuideEdits["moveSection"]>(async () => null),
  };
  return {
    edits,
    useEdits: vi.fn<GuideSeam["useEdits"]>(() => edits),
    useSections: vi.fn<GuideSeam["useSections"]>(() => (loading ? undefined : sections)),
    useEntryText: vi.fn<GuideSeam["useEntryText"]>((entry) => (entry === null ? null : (texts[titleOf(sections, entry) ?? ""] ?? null))),
    useTextHits: vi.fn<GuideSeam["useTextHits"]>(textHits),
  };
}
