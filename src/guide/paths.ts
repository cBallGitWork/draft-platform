// Where the Guide is (spec/23), and each entry's own address, so a link can open it (S23.11).

import type { Id } from "../../convex/_generated/dataModel";
import type { EntryKey } from "../../convex/guide/entryTexts";
import type { GuideSection } from "../../convex/guide/guide";
import { settingsPath } from "../leagueSettings/paths";
import { idOf } from "../shared/search";

/** The Guide, from the top bar's link (S23.3). */
export const GUIDE_PATH = "/guide";

/** The address's search: the entry open, the admin's own by its id or a formation's or classic
 *  side's by its name; none opens the first. */
export type GuideSearch = { entry?: Id<"guideEntries">; preset?: string; classic?: string };

/** Which entry a listed one is, without its title. */
export const keyOf = (entry: GuideSection["entries"][number]): EntryKey =>
  "entryId" in entry ? { entryId: entry.entryId } : { formation: entry.formation };

/** Whether two keys name the same entry. */
export const sameEntry = (a: EntryKey, b: EntryKey) =>
  "entryId" in a ? "entryId" in b && a.entryId === b.entryId : "formation" in b && a.formation.kind === b.formation.kind && a.formation.name === b.formation.name;

/** The Guide entries our own terms' hover help opens, by title (S23.11). Never one of the basics
 *  (S23.6). */
export const TERM_ENTRIES = {
  awayMode: "Away mode",
  notFinal: "Not final",
  bestRole: "Suits and Best role",
  liveFeed: "Live feed",
  rolePoints: "Role points",
  tradeReview: "Trades and trade review",
  bids: "Released players and bids",
} as const;
export type TermEntry = (typeof TERM_ENTRIES)[keyof typeof TERM_ENTRIES];

/** The league pages an entry links by name in square brackets ("Whether your league plays roles is
 *  in its [Rules]."), each opening the reader's current league's (S23.8, S23.18). Rules is League
 *  settings, read-only for every manager (S03.12). */
export const LEAGUE_PAGE_LINKS: Readonly<Record<string, (leagueId: string) => string>> = { Rules: settingsPath, "League settings": settingsPath }; // one-home-ok: the name an entry's held text brackets, matched as written there (S23.18)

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
