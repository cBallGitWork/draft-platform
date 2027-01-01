// Where the Guide is (spec/23), and each entry's own address, so a link can open it (S23.11).

import type { Id } from "../../convex/_generated/dataModel";
import type { EntryKey } from "../../convex/guide/entryTexts";
import type { GuideSection } from "../../convex/guide/guide";
import type { GuideTerm } from "../../convex/guide/terms";
import { rulesPath } from "../leagueSettings/paths";
import { idOf, textOf } from "../shared/search";
import { tableTabLink } from "../table/paths";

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

type Entry = GuideSection["entries"][number];
export type FormationEntry = Extract<Entry, { formation: unknown }>;
/** A row a section lists, in the Guide and the admin's Guide tab: one of its own entries, or in
 *  Tactics the Formations or Classic sides block, wherever the admin moved it among those (S23.21). */
export type Row = { entry: Extract<Entry, { entryId: unknown }> } | { kind: FormationEntry["formation"]["kind"]; entries: FormationEntry[] };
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

/** Our own terms whose hover help is a Guide entry, each found by the term its entry is tied to,
 *  never by its title, so the admin retitling it keeps the help (S23.11; #3204). Never one of the
 *  basics (S23.6). */
export const TERM_ENTRIES = {
  awayMode: "awayMode",
  notFinal: "notFinal",
  bestRole: "bestRole",
  liveFeed: "liveFeed",
  rolePoints: "rolePoints",
  statPoints: "statPoints",
  tradeReview: "tradeReview",
  bids: "bids",
  bestXi: "bestXi",
  movement: "movement",
  roles: "roles",
} as const satisfies Record<Exclude<GuideTerm, LinkEntry>, GuideTerm>;
export type TermEntry = Exclude<GuideTerm, LinkEntry>;

/** The entries a screen's link opens, each found by the key its entry is tied to, as a term's is, so
 *  the admin retitling it keeps the link: Home's how a draft works (S12.80; #5044), and the Rules'
 *  auto-subs and free agents (S03.19; #5101). Never hover help (S23.6). */
export const LINK_ENTRIES = { draft: "draft", autoSubs: "autoSubs", freeAgents: "freeAgents" } as const satisfies Partial<Record<GuideTerm, GuideTerm>>;
export type LinkEntry = (typeof LINK_ENTRIES)[keyof typeof LINK_ENTRIES];

/** The Guide entry tied to `term`, among the listed sections. */
export const termEntryIn = (sections: readonly GuideSection[], term: GuideTerm) =>
  sections.flatMap((section) => section.entries).find((entry) => "term" in entry && entry.term === term);

/** A link's `to` and `search`. */
export type PageLink = { to: string; search?: Record<string, string | undefined> };

const rulesLink = (leagueId: string): PageLink => ({ to: rulesPath(leagueId) });

/** The league pages an entry links by name in square brackets ("Whether your league plays roles is
 *  in its [Rules]."), each opening the reader's current league's (S23.8, S23.18). Rules is League
 *  settings, read-only for every manager (S03.12); Scoring is the Table page's Scoring tab (S12.19). */
export const LEAGUE_PAGE_LINKS: Readonly<Record<string, (leagueId: string) => PageLink>> = {
  Rules: rulesLink,
  "League settings": rulesLink,
  Scoring: () => tableTabLink("scoring"),
}; // one-home-ok: the names an entry's held text brackets, matched as written there (S23.18)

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

/** The search as the address holds it, anything else dropped. */
export function guideSearchOf(search: Record<string, unknown>): GuideSearch {
  return { entry: idOf<"guideEntries">(search.entry), preset: textOf(search.preset), classic: textOf(search.classic) };
}
