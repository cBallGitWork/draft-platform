import { defineTable } from "convex/server";
import { v } from "convex/values";
import { formationKind } from "../guide/formationEntries";
import { guideTerm } from "../guide/terms";

// The Guide (spec/23): its sections down the left and each section's entries, held as data so the
// admin edits them on his dashboard without a build (S23.13), and an edit shows at once (S23.15).
export const guideTables = {
  guideSections: defineTable({
    title: v.string(),
    /** Where it stands down the left: 0 first, with no gaps. */
    order: v.number(),
    /** Set on Tactics alone: the section the formation entries are listed in (S23.7). */
    holdsFormations: v.optional(v.literal(true)),
    /** Tactics alone, once the admin has moved them: where its Formations and Classic sides rows
     *  stand among its own entries, in order, each under its first `entriesAbove` entries. Unset,
     *  both sit at its foot (#3395). */
    formationBlocks: v.optional(v.array(v.object({ kind: formationKind, entriesAbove: v.number() }))),
  }).index("by_order", ["order"]),
  guideEntries: defineTable({
    sectionId: v.id("guideSections"),
    title: v.string(),
    /** Left on an entry added before its text moved to guideEntryTexts; the one-off
     *  migrations/guideEntryTexts moves it there, and then this goes (#2779). */
    text: v.optional(v.string()),
    /** Where it stands in its section: 0 first, with no gaps. */
    order: v.number(),
    /** The term whose hover help this entry is (S23.11): kept whatever the admin retitles it (#3204). */
    term: v.optional(guideTerm),
  }).index("by_section_and_order", ["sectionId", "order"]),
  /** An entry's text, plain for now (S23.9), held apart from the entry so reading the Guide's list
   *  reads titles alone and stays under Convex's read limit at its caps; it loads when the entry is
   *  opened (#2779). */
  guideEntryTexts: defineTable({
    entryId: v.id("guideEntries"),
    text: v.string(),
  })
    .index("by_entry", ["entryId"])
    // The Guide's search box finds an entry by a word in its text (S23.10).
    .searchIndex("search_text", { searchField: "text" }),
  /** The admin's edit to a formation's or classic side's entry, by its name: the one held
   *  description the Guide and the formation window both show (S23.7, S05.61), and its place among
   *  Tactics' formation entries. A formation with no row shows Claude's description, at the foot. */
  guideFormationEntries: defineTable({
    kind: formationKind,
    name: v.string(),
    text: v.optional(v.string()),
    order: v.optional(v.number()),
  }).index("by_kind_and_name", ["kind", "name"]),
};
