import { useRouter } from "@tanstack/react-router";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";

// A list page's filters, sort and choices, kept while the manager opens a player's card and comes
// Back (#4462): the card is its own page, so the list's page is drawn afresh. Kept for the history
// entry it was left at and the league it was left in, so Back finds it, while a visit from the menu,
// a new entry, or a switch to another league, which keeps the entry (#4629), opens as new.
// Held beside the router (ShellApp.tsx), so it is gone on a reload, as keptOffer.tsx's offer is.

type Kept = { entry: string; leagueId: Id<"leagues">; view: unknown };

const KeptViews = createContext<Map<string, Kept> | null>(null);

export function KeptViewsProvider({ children }: { children: ReactNode }) {
  const [kept] = useState(() => new Map<string, Kept>());
  return <KeptViews.Provider value={kept}>{children}</KeptViews.Provider>;
}

/** What `page` (one name per list) kept when the manager left this history entry in `leagueId`, if
 *  he left it from here, and how to keep it as it stands. `elsewhere` says he left this entry in
 *  another league, so the address's own choices are that league's too. Without the provider
 *  nothing is kept. */
export function useKeptView<View>(page: string, leagueId: Id<"leagues">) {
  const kept = useContext(KeptViews);
  const router = useRouter();
  const [entry] = useState(() => router.history.location.state.__TSR_key ?? "");
  const [was] = useState(() => {
    const left = kept?.get(page);
    return left?.entry === entry ? left : undefined;
  });
  const here = was?.leagueId === leagueId;
  return {
    kept: here ? (was.view as View) : undefined,
    elsewhere: was !== undefined && !here,
    keep: (view: View) => void kept?.set(page, { entry, leagueId, view }),
  };
}
