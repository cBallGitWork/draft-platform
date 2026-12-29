import { useRouter } from "@tanstack/react-router";
import { createContext, useContext, useState, type ReactNode } from "react";

// A list page's filters, sort and choices, kept while the manager opens a player's card and comes
// Back (#4462): the card is its own page, so the list's page is drawn afresh. Kept for the history
// entry it was left at, so Back finds it, while a visit from the menu, a new entry, opens as new.
// Held beside the router (ShellApp.tsx), so it is gone on a reload, as keptOffer.tsx's offer is.

type Kept = { entry: string; view: unknown };

const KeptViews = createContext<Map<string, Kept> | null>(null);

export function KeptViewsProvider({ children }: { children: ReactNode }) {
  const [kept] = useState(() => new Map<string, Kept>());
  return <KeptViews.Provider value={kept}>{children}</KeptViews.Provider>;
}

/** What `page` (one name per list) kept when the manager left this history entry, if he left it
 *  from here, and how to keep it as it stands. Without the provider nothing is kept. */
export function useKeptView<View>(page: string) {
  const kept = useContext(KeptViews);
  const router = useRouter();
  const [entry] = useState(() => router.history.location.state.__TSR_key ?? "");
  const [first] = useState(() => {
    const was = kept?.get(page);
    return was?.entry === entry ? (was.view as View) : undefined;
  });
  return {
    kept: first,
    keep: (view: View) => void kept?.set(page, { entry, view }),
  };
}
