// The preview's Guide (src/guide/preview.ts) is Claude's first draft, so each term's hover help
// finds its entry there and links to it (S23.11; #3199).

import { expect, it } from "vitest";
import { FIRST_GUIDE } from "../../../convex/guide/firstEntries";
import { previewGuide } from "../../../src/guide/preview";
import { keyOf, TERM_ENTRIES, termEntryIn } from "../../../src/guide/paths";

const sections = previewGuide.useSections() ?? [];
const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries);

it("S23.11: the preview's Guide holds every term's entry with its drafted title and text", () => {
  for (const term of Object.values(TERM_ENTRIES)) {
    const entry = termEntryIn(sections, term);
    const draft = drafted.find((each) => each.term === term);
    expect(entry?.title, term).toBe(draft?.title);
    expect(previewGuide.useEntryText(entry === undefined ? null : keyOf(entry)), term).toBe(draft?.text);
  }
});

it("S23.11: the preview's sections are the first draft's, in order", () => {
  expect(sections.map(({ title }) => title)).toEqual(FIRST_GUIDE.map(({ section }) => section));
});
