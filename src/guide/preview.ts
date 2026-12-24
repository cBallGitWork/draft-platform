// The Guide in the preview (src/app/preview.ts): five sections, the last empty, Tactics with the
// formation entries the site lists, and a few entries' made-up text; the search finds a word in
// that text.

import type { Id } from "../../convex/_generated/dataModel";
import { holdsAtWordStart, LISTED_FORMATIONS } from "../../convex/guide/formationEntries";
import { previewSays } from "../shared/preview";
import type { EntryKey, GuideSeam, GuideSection } from "./seam";

const texts: Record<string, string> = {
  "The table": "Three points for a win, one for a draw. A total marked prov. can still change.",
  Roles: "A role is what you tell a starter to do in his slot.\n\nEvery role has a run, where he goes on the pitch.",
  Runs: "A run is where a role sends him on the pitch. A run never changes points.",
  "Live points and prov.": "During a match, points move as it is played. Until every match locks, a total is provisional, marked prov.",
  "Auto-subs": "Once a starter's match is over without him, a bench player comes on. Until then his points are prov.",
};

const section = (number: number, title: string, entries: readonly string[], formations = false): GuideSection => ({
  sectionId: `preview-section-${number}` as Id<"guideSections">,
  title,
  entries: [
    ...entries.map((entry) => ({ entryId: `preview-${entry}` as Id<"guideEntries">, title: entry })),
    ...(formations ? LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name })) : []),
  ],
});

const sections = [
  section(1, "The basics", ["The table"]),
  section(2, "Tactics", ["Roles", "Runs", "Stars", "Team instructions", "Quick Pick"], true),
  section(3, "Matchday", ["Live points and prov.", "Auto-subs"]),
  section(4, "Between gameweeks", ["Waivers", "Trades"]),
  section(5, "Draft day", []),
];

const textOf = (entry: EntryKey | null) =>
  entry === null
    ? null
    : "entryId" in entry
    ? (texts[entry.entryId.replace("preview-", "")] ?? "")
    : (LISTED_FORMATIONS.find(({ kind, name }) => kind === entry.formation.kind && name === entry.formation.name)?.text ?? null);

const nothingSaved = previewSays("nothing was saved");
const edits = {
  editEntry: nothingSaved,
  editFormationEntry: nothingSaved,
  addEntry: nothingSaved,
  removeEntry: nothingSaved,
  moveEntry: nothingSaved,
  moveFormationEntry: nothingSaved,
  moveFormationBlock: nothingSaved,
  addSection: nothingSaved,
  renameSection: nothingSaved,
  removeSection: nothingSaved,
  moveSection: nothingSaved,
};

export const previewGuide: GuideSeam = {
  useSections: () => sections,
  useEntryText: textOf,
  useTextHits: (term) => ({
    entries: Object.entries(texts)
      .filter(([, text]) => holdsAtWordStart(text, term))
      .map(([title]) => ({ entryId: `preview-${title}` as Id<"guideEntries"> })),
    more: false,
  }),
  useEdits: () => edits,
};
