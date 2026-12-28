// A scoring set's categories by name (spec/14: the rules editor uses full names): what the editor
// lists, what a refusal names, and what a patch's letter says changed.

import type { OwnStat } from "./ownStats";
import { STAT_CATALOGUE } from "./statCatalogueList";

const CATALOGUE_NAMES: ReadonlyMap<string, string> = new Map(STAT_CATALOGUE.map(({ stat, name }) => [stat, name]));
const CATALOGUE_SHORT_CODES: ReadonlyMap<string, string> = new Map(STAT_CATALOGUE.map(({ stat, shortCode }) => [stat, shortCode]));

/** What naming an own stat reads of it: a read that sends own stats to a screen sends only these. */
type NamedOwnStat = Pick<OwnStat, "stat" | "name" | "shortCode">;

/** A category's short code, for a dense table's head (spec/14: G, A, CS), found as its name is. */
export function categoryShortCode(stat: string, ownStats: readonly NamedOwnStat[] = []): string {
  return ownStats.find((own) => own.stat === stat)?.shortCode ?? CATALOGUE_SHORT_CODES.get(stat) ?? stat;
}

/** A category as a dense table's column (spec/14 `S14.30`): its key, short code and full name. */
export const statColumnOf = (stat: string, ownStats: readonly NamedOwnStat[] = []) => ({ stat, shortCode: categoryShortCode(stat, ownStats), name: categoryName(stat, ownStats) });

/** A category's full name: the site's own stat's, else the catalogue's, else its key, so a
 *  stat in neither, which a rule is refused for (ruleChecks.ts), can still be named. */
export function categoryName(stat: string, ownStats: readonly NamedOwnStat[] = []): string {
  return ownStats.find((own) => own.stat === stat)?.name ?? CATALOGUE_NAMES.get(stat) ?? stat;
}

/** The words' first plural, made one: "Key passes" → "Key pass", "Shots on target" → "Shot on
 *  target"; "Dispossessed" has none. */
const oneOf = (words: string) => words.replace(/\b(\w+?)(?:(ie)s|(ss|sh|ch)es|(?<!s)s)\b/, (_, stem: string, y?: string, hiss?: string) => `${stem}${y === undefined ? (hiss ?? "") : "y"}`);

/** A stat's name as `count` of it reads: "1 key pass", "3 key passes". */
export const countedName = (name: string, count: number): string => (count === 1 ? oneOf(name) : name);
