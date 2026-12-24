import type { GuideSection } from "./seam";

// A section's rows as the Guide and the admin's Guide tab draw them: its own entries, and in
// Tactics the Formations and Classic sides blocks wherever the admin moved them among those
// (spec/23 S23.21).

type Entry = GuideSection["entries"][number];
type OwnEntry = Extract<Entry, { entryId: unknown }>;
export type FormationEntry = Extract<Entry, { formation: unknown }>;
/** One of a section's own entries, or a block of formation entries under one fold. */
export type Row = { entry: OwnEntry } | { kind: FormationEntry["formation"]["kind"]; entries: FormationEntry[] };
export type Block = Extract<Row, { kind: unknown }>;

/** A section's rows in the list's order, each block's entries gathered under it. */
export function rowsOf(entries: readonly Entry[]): Row[] {
  const rows: Row[] = [];
  for (const entry of entries) {
    const last = rows.at(-1);
    if ("entryId" in entry) rows.push({ entry });
    else if (last !== undefined && "kind" in last && last.kind === entry.formation.kind) last.entries.push(entry);
    else rows.push({ kind: entry.formation.kind, entries: [entry] });
  }
  return rows;
}
