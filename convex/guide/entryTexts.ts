import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { callerEmail } from "../shared/leagueAccess";
import { formationKey, LISTED_FORMATIONS, type FormationKind } from "./formationEntries";

// The Guide's entries' text (spec/23), loaded one entry at a time as it is opened, never with the
// list (guide.ts `list`), so the Guide at its caps stays under Convex's read limit (#2779). An
// entry's text is held in its own row (guideEntryTexts); a formation entry's is the admin's edit,
// held by name, else Claude's (S23.7, S05.61).

/** Which entry: the admin's own, or a formation's or classic side's, by its name. */
export const entryKey = v.union(v.object({ entryId: v.id("guideEntries") }), v.object({ formation: formationKey }));
export type EntryKey = Infer<typeof entryKey>;

/** The row holding an entry's text. */
function textRowOf(ctx: QueryCtx, entryId: Id<"guideEntries">) {
  return ctx.db
    .query("guideEntryTexts")
    .withIndex("by_entry", (q) => q.eq("entryId", entryId))
    .unique();
}

/** The admin's entry's text as held, or null once the entry has gone. */
export async function heldText(ctx: QueryCtx, entryId: Id<"guideEntries">) {
  // An entry the one-off (migrations/guideEntryTexts) hasn't reached yet still holds its own text.
  return (await textRowOf(ctx, entryId))?.text ?? (await ctx.db.get("guideEntries", entryId))?.text ?? null;
}

/** Holds `text` as the entry's, over its row or in a new one. */
export async function holdText(ctx: MutationCtx, entryId: Id<"guideEntries">, text: string) {
  const row = await textRowOf(ctx, entryId);
  if (row === null) await ctx.db.insert("guideEntryTexts", { entryId, text });
  else await ctx.db.patch("guideEntryTexts", row._id, { text });
}

/** Removes the entry's text with it. */
export async function dropText(ctx: MutationCtx, entryId: Id<"guideEntries">) {
  const row = await textRowOf(ctx, entryId);
  if (row !== null) await ctx.db.delete("guideEntryTexts", row._id);
}

/** The admin's held edit to a formation's entry, if he made one. */
export function formationEditOf(ctx: QueryCtx, kind: FormationKind, name: string) {
  return ctx.db
    .query("guideFormationEntries")
    .withIndex("by_kind_and_name", (q) => q.eq("kind", kind).eq("name", name))
    .unique();
}

/** An entry's text, loaded as it is opened, for anyone signed in (S23.4): a formation's is the
 *  admin's edit, else Claude's (S23.7, S05.61). Null once the entry has gone. */
export const entryText = query({
  args: { entry: entryKey },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { entry }) => {
    await callerEmail(ctx);
    if ("entryId" in entry) return heldText(ctx, entry.entryId);
    const { kind, name } = entry.formation;
    const listed = LISTED_FORMATIONS.find((each) => each.kind === kind && each.name === name);
    if (listed === undefined) return null;
    return (await formationEditOf(ctx, kind, name))?.text ?? listed.text;
  },
});
