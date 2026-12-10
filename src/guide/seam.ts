// The seam for the Guide (spec/23): its sections and entries' titles, an entry's text as it is
// opened, and a search of its text. Convex fills it in live (liveGuide.ts); the preview and the
// tests hand the page their own.

import type { EntryKey } from "../../convex/guide/entryTexts";
import type { GuideSection } from "../../convex/guide/guide";

export type { EntryKey, GuideSection };

/** What a search of the Guide's text found: the entries, and whether there were more. */
export type TextHits = { entries: readonly EntryKey[]; more: boolean };

export type GuideSeam = {
  /** Every section with its entries' titles, in order, live (a hook): undefined while it loads. */
  useSections(): readonly GuideSection[] | undefined;
  /** An entry's text, live (a hook): null once it has gone, undefined while it loads. */
  useEntryText(entry: EntryKey): string | null | undefined;
  /** The entries whose text holds `term`, live (a hook): undefined while it loads. */
  useTextHits(term: string): TextHits | undefined;
};
