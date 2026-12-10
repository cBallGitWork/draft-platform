import { v, type Infer } from "convex/values";
import { classicDescriptionOf, FIRST_CLASSIC_FORMATIONS, type ClassicFormation } from "../lineup/classicFormations";
import { FIRST_PRESETS, presetDescriptionOf } from "../lineup/presets";

// The Guide's formation entries (spec/23 S23.7): one per preset and classic side the site lists,
// under Tactics, following the list, never a copy of it, so a formation added to the list gets its
// entry by itself. Its text is the one held description the formation window shows (S05.61):
// Claude's, until the admin edits it, his edit held by name and read by both (S23.12). No server
// imports, so the formation window reads it too.

/** A formation entry's list: the presets or the classic sides. */
export const formationKind = v.union(v.literal("preset"), v.literal("classic"));
export type FormationKind = Infer<typeof formationKind>;

/** Which formation entry: its list, and its name. */
export const formationKey = v.object({ kind: formationKind, name: v.string() });

/** One formation entry's text: the admin's edit, or Claude's. */
export const heldDescription = v.object({ kind: formationKind, name: v.string(), text: v.string() });
export type HeldDescription = Infer<typeof heldDescription>;

/** Every formation entry the site lists, presets then classic sides, each with Claude's text. */
export const LISTED_FORMATIONS: readonly HeldDescription[] = [
  ...FIRST_PRESETS.flatMap(({ name }) => {
    const text = presetDescriptionOf(name);
    return text === undefined ? [] : [{ kind: "preset" as const, name, text }];
  }),
  ...FIRST_CLASSIC_FORMATIONS.map((each) => ({ kind: "classic" as const, name: each.name, text: classicDescriptionOf(each) })),
];

/** Whether `term` sits at the start of a word in `text`, as the search index matches the admin's
 *  entries (S23.10; Craig, 10 Dec 2026, on #3170): "prov" finds "prov.", not "improve". */
export function holdsAtWordStart(text: string, term: string): boolean {
  const lower = text.toLowerCase();
  const wanted = term.trim().toLowerCase();
  if (wanted === "") return false;
  for (let at = lower.indexOf(wanted); at !== -1; at = lower.indexOf(wanted, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(lower[at - 1])) return true;
  }
  return false;
}

/** The descriptions the formation window shows: the admin's held edit by name, else Claude's. */
export function describedWith(held: readonly HeldDescription[]) {
  const edited = (kind: FormationKind, name: string) => held.find((each) => each.kind === kind && each.name === name)?.text;
  return {
    preset: (name: string): string | undefined => edited("preset", name) ?? presetDescriptionOf(name),
    classic: (formation: Pick<ClassicFormation, "name" | "description">): string => edited("classic", formation.name) ?? classicDescriptionOf(formation),
  };
}
