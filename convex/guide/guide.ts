import { v, type Infer } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { adminOf, callerEmail, refuse } from "../shared/leagueAccess";
import { takeAllOrThrow } from "../shared/cappedRead";
import { typedName, typedText } from "../shared/typedText";
import { dropText, formationEditOf, holdText } from "./entryTexts";
import { arriving, blocksFollow, blocksIn, leaving, tacticsRows, withBlocks } from "./formationBlocks";
import { formationKey as formation, formationKind, heldDescription, LISTED_FORMATIONS, type FormationKind } from "./formationEntries";
import { GUIDE_ENTRIES_MOST, GUIDE_FORMATIONS_MOST, GUIDE_SECTIONS_MOST, GUIDE_TEXT_MAX, GUIDE_TITLE_MAX } from "./guideLimits";
import { guideTerm } from "./terms";

// The Guide (spec/23): sections down the left, each with its entries in order. Every signed-in
// manager reads it (S23.4); the admin alone changes it, an entry's text and adding, removing and
// reordering entries and sections (S23.13), and a change shows at once, with no drafts (S23.15).
// Tactics also lists an entry per formation and classic side (S23.7; formationEntries.ts), which
// follow the formations list: the admin edits their text and moves them within Tactics, but can't
// remove them or add one (S23.16), and moves their two rows as blocks (formationBlocks.ts).

/** Why a change to the Guide was refused, as the admin is told it. */
export const guideRefusals = {
  title: { blank: "Give it a title.", tooLong: `A title is up to ${GUIDE_TITLE_MAX} characters.` },
  text: { blank: "Write the entry first.", tooLong: `An entry is up to ${GUIDE_TEXT_MAX} characters.` },
  noSection: "That section has been removed.",
  noEntry: "That entry has been removed.",
  sectionsFull: `The Guide holds up to ${GUIDE_SECTIONS_MOST} sections.`,
  sectionFull: `A section holds up to ${GUIDE_ENTRIES_MOST} entries.`,
  /** S23.14: a section goes only once it is empty. */
  notEmpty: "Move or remove this section's entries first.",
  noPlace: "That place isn't in the list.",
  /** S23.16: a formation entry comes and goes with the formations list, never added by hand. */
  noFormation: "That formation isn't in the formations list.",
  formationsFull: `The Guide holds up to ${GUIDE_FORMATIONS_MOST} formation entries.`,
} as const;

// The list carries titles alone, and an entry's text loads when it is opened (entryTexts.ts), so
// the Guide at its caps stays under Convex's read limit (#2779).
const guideEntry = v.union(
  // The term whose hover help it is, if any (terms.ts).
  v.object({ entryId: v.id("guideEntries"), title: v.string(), term: v.optional(guideTerm) }),
  // A formation's entry's title is its name.
  v.object({ formation, title: v.string() }),
);
const guideSection = v.object({ sectionId: v.id("guideSections"), title: v.string(), entries: v.array(guideEntry) });
/** One section of the Guide as the list sends it. */
export type GuideSection = Infer<typeof guideSection>;

/** The Guide's sections, in order. */
export function sectionsOf(ctx: QueryCtx) {
  return takeAllOrThrow(ctx.db.query("guideSections").withIndex("by_order"), GUIDE_SECTIONS_MOST, guideRefusals.sectionsFull);
}

/** A section's entries, in order. */
export function entriesOf(ctx: QueryCtx, sectionId: Id<"guideSections">) {
  return takeAllOrThrow(
    ctx.db.query("guideEntries").withIndex("by_section_and_order", (q) => q.eq("sectionId", sectionId)),
    GUIDE_ENTRIES_MOST,
    guideRefusals.sectionFull,
  );
}

/** The admin's held edits to the formation entries. */
export function formationEditsOf(ctx: QueryCtx) {
  return takeAllOrThrow(ctx.db.query("guideFormationEntries"), GUIDE_FORMATIONS_MOST, guideRefusals.formationsFull);
}

/** Every listed formation's entry in its place among Tactics' formation entries: those the admin
 *  moved in his order, then the rest in the list's (S23.7). */
async function formationEntriesOf(ctx: QueryCtx) {
  const edits = await formationEditsOf(ctx);
  const placeOf = ({ kind, name }: { kind: FormationKind; name: string }) =>
    edits.find((row) => row.kind === kind && row.name === name)?.order ?? Infinity;
  // Array.sort is stable, so the formations at the foot keep the list's order.
  return [...LISTED_FORMATIONS].sort((a, b) => placeOf(a) - placeOf(b)).map(({ kind, name }) => ({ formation: { kind, name }, title: name }));
}

/** The whole Guide, sections and their entries' titles in order, for anyone signed in (S23.4).
 *  Tactics lists its own entries with the formation entries' two blocks among them (S23.7). */
export const list = query({
  args: {},
  returns: v.array(guideSection),
  handler: async (ctx) => {
    await callerEmail(ctx);
    return Promise.all(
      (await sectionsOf(ctx)).map(async (section) => {
        const own: GuideSection["entries"] = (await entriesOf(ctx, section._id)).map((entry) => ({ entryId: entry._id, title: entry.title, term: entry.term }));
        const formations = section.holdsFormations ? await formationEntriesOf(ctx) : [];
        const entries = section.holdsFormations ? withBlocks(own, section, (kind) => formations.filter((entry) => entry.formation.kind === kind)) : own;
        return { sectionId: section._id, title: section.title, entries };
      }),
    );
  },
});

/** The admin's edits to the formation descriptions, which the formation window shows in place of
 *  Claude's (S05.61; formationEntries.ts `describedWith`), for anyone signed in. */
export const formationDescriptions = query({
  args: {},
  returns: v.array(heldDescription),
  handler: async (ctx) => {
    await callerEmail(ctx);
    return (await formationEditsOf(ctx)).flatMap(({ kind, name, text }) => (text === undefined ? [] : [{ kind, name, text }]));
  },
});

/** Numbers `rows` 0, 1, 2 in the order given, writing only those whose place changed. */
async function renumber(ctx: MutationCtx, rows: Doc<"guideSections">[] | Doc<"guideEntries">[]) {
  for (const [order, row] of rows.entries()) {
    if (row.order === order) continue;
    if ("sectionId" in row) await ctx.db.patch("guideEntries", row._id, { order });
    else await ctx.db.patch("guideSections", row._id, { order });
  }
}

/** `rows` with `row` put at `place`, refused when there is no such place. */
function placed<Row>(rows: Row[], row: Row, place: number): Row[] {
  if (!Number.isInteger(place) || place < 0 || place > rows.length) refuse(guideRefusals.noPlace);
  return [...rows.slice(0, place), row, ...rows.slice(place)];
}

/** The section, if the caller is the admin and it is still there. */
async function adminsSection(ctx: MutationCtx, sectionId: Id<"guideSections">) {
  await adminOf(ctx);
  return (await ctx.db.get("guideSections", sectionId)) ?? refuse(guideRefusals.noSection);
}

/** The entry, if the caller is the admin and it is still there. */
async function adminsEntry(ctx: MutationCtx, entryId: Id<"guideEntries">) {
  await adminOf(ctx);
  return (await ctx.db.get("guideEntries", entryId)) ?? refuse(guideRefusals.noEntry);
}

/** The admin adds a section at the foot of the list. */
export const addSection = mutation({
  args: { title: v.string() },
  returns: v.id("guideSections"),
  handler: async (ctx, args) => {
    await adminOf(ctx);
    const title = typedName(args.title, GUIDE_TITLE_MAX, guideRefusals.title);
    const sections = await sectionsOf(ctx);
    if (sections.length >= GUIDE_SECTIONS_MOST) refuse(guideRefusals.sectionsFull);
    return ctx.db.insert("guideSections", { title, order: sections.length });
  },
});

/** The admin renames a section. */
export const renameSection = mutation({
  args: { sectionId: v.id("guideSections"), title: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await adminsSection(ctx, args.sectionId);
    await ctx.db.patch("guideSections", args.sectionId, { title: typedName(args.title, GUIDE_TITLE_MAX, guideRefusals.title) });
    return null;
  },
});

/** The admin removes a section, only once it holds no entries (S23.14). */
export const removeSection = mutation({
  args: { sectionId: v.id("guideSections") },
  returns: v.null(),
  handler: async (ctx, { sectionId }) => {
    const section = await adminsSection(ctx, sectionId);
    // Tactics always holds the formation entries (S23.7).
    if (section.holdsFormations || (await entriesOf(ctx, sectionId)).length > 0) refuse(guideRefusals.notEmpty);
    await ctx.db.delete("guideSections", sectionId);
    await renumber(ctx, await sectionsOf(ctx));
    return null;
  },
});

/** The admin moves a section to `place` down the left, 0 first. */
export const moveSection = mutation({
  args: { sectionId: v.id("guideSections"), place: v.number() },
  returns: v.null(),
  handler: async (ctx, { sectionId, place }) => {
    const section = await adminsSection(ctx, sectionId);
    const others = (await sectionsOf(ctx)).filter((row) => row._id !== sectionId);
    await renumber(ctx, placed(others, section, place));
    return null;
  },
});

/** The admin adds an entry at the foot of a section. */
export const addEntry = mutation({
  args: { sectionId: v.id("guideSections"), title: v.string(), text: v.string() },
  returns: v.id("guideEntries"),
  handler: async (ctx, args) => {
    await adminsSection(ctx, args.sectionId);
    const title = typedName(args.title, GUIDE_TITLE_MAX, guideRefusals.title);
    const text = typedText(args.text, GUIDE_TEXT_MAX, guideRefusals.text);
    const entries = await entriesOf(ctx, args.sectionId);
    if (entries.length >= GUIDE_ENTRIES_MOST) refuse(guideRefusals.sectionFull);
    const entryId = await ctx.db.insert("guideEntries", { sectionId: args.sectionId, title, order: entries.length });
    await holdText(ctx, entryId, text);
    return entryId;
  },
});

/** The admin rewrites an entry's title and text; managers read it at once (S23.15). */
export const editEntry = mutation({
  args: { entryId: v.id("guideEntries"), title: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await adminsEntry(ctx, args.entryId);
    const title = typedName(args.title, GUIDE_TITLE_MAX, guideRefusals.title);
    const text = typedText(args.text, GUIDE_TEXT_MAX, guideRefusals.text);
    await ctx.db.patch("guideEntries", args.entryId, { title });
    await holdText(ctx, args.entryId, text);
    return null;
  },
});

/** The admin removes an entry for good. */
export const removeEntry = mutation({
  args: { entryId: v.id("guideEntries") },
  returns: v.null(),
  handler: async (ctx, { entryId }) => {
    const entry = await adminsEntry(ctx, entryId);
    await ctx.db.delete("guideEntries", entryId);
    await dropText(ctx, entryId);
    await blocksFollow(ctx, entry.sectionId, leaving(entry.order));
    await renumber(ctx, await entriesOf(ctx, entry.sectionId));
    return null;
  },
});

/** The admin moves an entry to `place` among a section's own entries, 0 first: its own, or another.
 *  Tactics' blocks keep their counts, so a move past a block is the block's (moveFormationBlock). */
export const moveEntry = mutation({
  args: { entryId: v.id("guideEntries"), sectionId: v.id("guideSections"), place: v.number() },
  returns: v.null(),
  handler: async (ctx, { entryId, sectionId, place }) => {
    const entry = await adminsEntry(ctx, entryId);
    if ((await ctx.db.get("guideSections", sectionId)) === null) refuse(guideRefusals.noSection);
    const others = (await entriesOf(ctx, sectionId)).filter((row) => row._id !== entryId);
    if (entry.sectionId !== sectionId) {
      if (others.length >= GUIDE_ENTRIES_MOST) refuse(guideRefusals.sectionFull);
      await ctx.db.patch("guideEntries", entryId, { sectionId });
      await blocksFollow(ctx, entry.sectionId, leaving(entry.order));
      await blocksFollow(ctx, sectionId, arriving(place));
    }
    await renumber(ctx, placed(others, entry, place));
    if (entry.sectionId !== sectionId) await renumber(ctx, await entriesOf(ctx, entry.sectionId)); // the section it left closes up
    return null;
  },
});

/** Refused unless the caller is the admin and the formation is listed: no formation entry is added
 *  by hand (S23.16). */
async function adminsFormation(ctx: MutationCtx, kind: FormationKind, name: string) {
  await adminOf(ctx);
  if (!LISTED_FORMATIONS.some((each) => each.kind === kind && each.name === name)) refuse(guideRefusals.noFormation);
}

/** Holds `change` on the formation's row, over it or in a new one. */
async function holdFormation(ctx: MutationCtx, kind: FormationKind, name: string, change: { text?: string; order?: number }) {
  const row = await formationEditOf(ctx, kind, name);
  if (row === null) await ctx.db.insert("guideFormationEntries", { kind, name, ...change });
  else await ctx.db.patch("guideFormationEntries", row._id, change);
}

/** The admin rewrites a formation entry's text: the one description the Guide and the formation
 *  window show, at once (S23.7, S05.61, S23.15). Its title stays the formation's name. */
export const editFormationEntry = mutation({
  args: { formation, text: v.string() },
  returns: v.null(),
  handler: async (ctx, { formation: { kind, name }, text }) => {
    await adminsFormation(ctx, kind, name);
    await holdFormation(ctx, kind, name, { text: typedText(text, GUIDE_TEXT_MAX, guideRefusals.text) });
    return null;
  },
});

/** The admin moves a formation entry to `place` inside its own row, the presets or the classic
 *  sides, 0 first: never out of it (S23.16, S23.21). */
export const moveFormationEntry = mutation({
  args: { formation, place: v.number() },
  returns: v.null(),
  handler: async (ctx, { formation: { kind, name }, place }) => {
    await adminsFormation(ctx, kind, name);
    const others = (await formationEntriesOf(ctx)).map((entry) => entry.formation).filter((each) => each.kind === kind && each.name !== name);
    for (const [order, each] of placed(others, { kind, name }, place).entries()) await holdFormation(ctx, each.kind, each.name, { order });
    return null;
  },
});

/** The admin moves Tactics' Formations or Classic sides row, its entries with it, to `place` among
 *  Tactics' rows, its own entries and the two blocks, 0 first (#3395). */
export const moveFormationBlock = mutation({
  args: { kind: formationKind, place: v.number() },
  returns: v.null(),
  handler: async (ctx, { kind, place }) => {
    await adminOf(ctx);
    const tactics = (await sectionsOf(ctx)).find((section) => section.holdsFormations) ?? refuse(guideRefusals.noSection);
    const rows = tacticsRows(tactics, (await entriesOf(ctx, tactics._id)).length).filter((row) => row !== kind);
    await ctx.db.patch("guideSections", tactics._id, { formationBlocks: blocksIn(placed(rows, kind, place)) });
    return null;
  },
});
