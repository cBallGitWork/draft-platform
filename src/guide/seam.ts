// The seam for the Guide (spec/23): its sections and entries' titles, an entry's text as it is
// opened, a search of its text, and the admin's edits (S23.13). Convex fills it in live
// (liveGuide.ts); the preview and the tests hand the page their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { EntryKey } from "../../convex/guide/entryTexts";
import type { GuideSection } from "../../convex/guide/guide";
import type { Change } from "../shared/refusal";

export type { EntryKey, GuideSection };

/** What a search of the Guide's text found: the entries, and whether there were more. */
export type TextHits = { entries: readonly EntryKey[]; more: boolean };

/** A formation's or classic side's entry, by its list and name. */
type FormationKey = Extract<EntryKey, { formation: unknown }>["formation"];

/** The admin's edits to the entries, shown to managers at once (S23.15). */
export type GuideEdits = {
  editEntry(entryId: Id<"guideEntries">, title: string, text: string): Change;
  /** A formation's or classic side's entry keeps its name as its title: only its text (S23.16). */
  editFormationEntry(formation: FormationKey, text: string): Change;
  /** A new entry at the foot of the section (S23.13). */
  addEntry(sectionId: Id<"guideSections">, title: string, text: string): Change;
  removeEntry(entryId: Id<"guideEntries">): Change;
  /** Moves the entry to `place` in the section, 0 first (S23.13). */
  moveEntry(entryId: Id<"guideEntries">, sectionId: Id<"guideSections">, place: number): Change;
  /** Moves a formation's or classic side's entry to `place` inside its own row, 0 first (S23.16,
   *  S23.21). */
  moveFormationEntry(formation: FormationKey, place: number): Change;
  /** Moves Tactics' Formations or Classic sides row, its entries with it, to `place` among
   *  Tactics' rows, its own entries and the two blocks, 0 first (#3395). */
  moveFormationBlock(kind: FormationKey["kind"], place: number): Change;
  /** A new section at the foot of the list (S23.13). */
  addSection(title: string): Change;
  renameSection(sectionId: Id<"guideSections">, title: string): Change;
  /** Only an empty section other than Tactics goes (S23.14). */
  removeSection(sectionId: Id<"guideSections">): Change;
  /** Moves the section to `place` down the list, 0 first (S23.13). */
  moveSection(sectionId: Id<"guideSections">, place: number): Change;
};

export type GuideSeam = {
  /** Every section with its entries' titles, in order, live (a hook): undefined while it loads. */
  useSections(): readonly GuideSection[] | undefined;
  /** An entry's text, live (a hook): null once it has gone, undefined while it loads; asked of no
   *  entry, null at once. */
  useEntryText(entry: EntryKey | null): string | null | undefined;
  /** The entries whose text holds `term`, live (a hook): undefined while it loads. */
  useTextHits(term: string): TextHits | undefined;
  /** The admin's edits (a hook). */
  useEdits(): GuideEdits;
};
