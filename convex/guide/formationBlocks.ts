import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { FormationKind } from "./formationEntries";

// Tactics' formation entries stand under two rows, Formations and Classic sides, which the admin
// moves as blocks among Tactics' own entries: "Moves them all together" (Craig, 24 Dec 2026, on
// #3395). Each block is held by how many own entries stand above it (schema/guide.ts).

/** Tactics' Formations and Classic sides rows in order, each under its first `entriesAbove`
 *  entries: both at its foot until the admin moves them. */
export function blocksOf(tactics: Doc<"guideSections">) {
  return tactics.formationBlocks ?? (["preset", "classic"] as const).map((kind) => ({ kind, entriesAbove: Infinity }));
}

/** Tactics' own entries with each block's rows put in its place among them. */
export function withBlocks<Row>(own: readonly Row[], tactics: Doc<"guideSections">, rowsOf: (kind: FormationKind) => Row[]): Row[] {
  const rows = [...own];
  // The lower block first, so the higher one's place among the own entries still holds.
  for (const { kind, entriesAbove } of [...blocksOf(tactics)].reverse()) rows.splice(Math.min(entriesAbove, own.length), 0, ...rowsOf(kind));
  return rows;
}

/** Tactics' rows in order, an own entry as null and a block as its kind. */
export function tacticsRows(tactics: Doc<"guideSections">, ownCount: number) {
  return withBlocks<FormationKind | null>(Array<null>(ownCount).fill(null), tactics, (kind) => [kind]);
}

/** The blocks as held, from Tactics' rows in their new order. */
export function blocksIn(rows: readonly (FormationKind | null)[]) {
  return rows.flatMap((row, at) => (row === null ? [] : [{ kind: row, entriesAbove: rows.slice(0, at).filter((each) => each === null).length }]));
}

/** Tactics' blocks keep their place among its entries as one goes or comes: `shift` takes a
 *  block's `entriesAbove` to its new count. Blocks never moved stay at the foot. */
export async function blocksFollow(ctx: MutationCtx, sectionId: Id<"guideSections">, shift: (entriesAbove: number) => number) {
  const section = await ctx.db.get("guideSections", sectionId);
  if (section?.formationBlocks === undefined) return;
  await ctx.db.patch("guideSections", sectionId, { formationBlocks: section.formationBlocks.map((block) => ({ ...block, entriesAbove: shift(block.entriesAbove) })) });
}

/** An entry going from `order`: a block under it moves up with the rest. */
export const leaving = (order: number) => (entriesAbove: number) => (entriesAbove > order ? entriesAbove - 1 : entriesAbove);

/** An entry coming in at `place`: a block under that place moves down with the rest; one over the
 *  foot stays over an entry put last, which lands at the section's foot. */
export const arriving = (place: number) => (entriesAbove: number) => (entriesAbove > place ? entriesAbove + 1 : entriesAbove);
