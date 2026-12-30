import { useState } from "react";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";

/** A players list's sort, by one of its columns, one of them the shown stat's. */
type ListSort<Column extends string> = { by: Column; descending: boolean };

/** A list's sort and shown stat as the manager left them (keptView.tsx). */
export type SortAndStat<Column extends string> = { sort: ListSort<Column | "stat">; stat: CatalogueStat | null };

/** A players list's sort and shown stat, as Scouting's and the draft room's keep them: a column
 *  head pressed again turns its order round, and a new one opens its own first way; a stat chosen
 *  is sorted by, its first way, and with none a sort by the stat goes back to the opening one.
 *  `kept` is the sort and stat it was left at, when the manager comes Back to it. */
export function useListSort<Column extends string>(opening: ListSort<Column | "stat">, firstDescending: Record<Column | "stat", boolean>, kept?: SortAndStat<Column>) {
  const [sort, setSort] = useState(kept?.sort ?? opening);
  const [stat, setStat] = useState<CatalogueStat | null>(kept?.stat ?? null);
  const sortBy = (by: Column | "stat") => setSort(by === sort.by ? { by, descending: !sort.descending } : { by, descending: firstDescending[by] });
  const show = (chosen: CatalogueStat | null) => {
    setStat(chosen);
    if (chosen !== null) setSort({ by: "stat", descending: firstDescending.stat });
    else if (sort.by === "stat") setSort(opening);
  };
  return { sort, sortBy, stat, show };
}
