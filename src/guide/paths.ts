// Where the Guide is (spec/23), and each entry's own address, so a link can open it (S23.11).

import type { Id } from "../../convex/_generated/dataModel";
import type { EntryKey } from "../../convex/guide/entryTexts";
import { idOf } from "../shared/search";

/** The Guide, from the top bar's link (S23.3). */
export const GUIDE_PATH = "/guide";

/** The address's search: the entry open, the admin's own by its id or a formation's or classic
 *  side's by its name; none opens the first. */
export type GuideSearch = { entry?: Id<"guideEntries">; preset?: string; classic?: string };

/** The search that opens `entry`. */
export function guideSearchFor(entry: EntryKey): GuideSearch {
  if ("entryId" in entry) return { entry: entry.entryId };
  return entry.formation.kind === "preset" ? { preset: entry.formation.name } : { classic: entry.formation.name };
}

/** The entry the search opens, or none. */
export function entryOf({ entry, preset, classic }: GuideSearch): EntryKey | null {
  if (entry !== undefined) return { entryId: entry };
  if (preset !== undefined) return { formation: { kind: "preset", name: preset } };
  if (classic !== undefined) return { formation: { kind: "classic", name: classic } };
  return null;
}

const nameOf = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

/** The search as the address holds it, anything else dropped. */
export function guideSearchOf(search: Record<string, unknown>): GuideSearch {
  return { entry: idOf<"guideEntries">(search.entry), preset: nameOf(search.preset), classic: nameOf(search.classic) };
}
