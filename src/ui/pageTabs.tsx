import { createContext, useContext, type ReactNode } from "react";

// A menu section's tabs, handed by the frame to the page's own title plate (Panel.tsx's PageSection),
// which draws them where the section's approved pictures have them. So every state of a page, its
// loading, its "no team" and its error page too, holds its tabs in the one place.

/** How many a tab holds, by its path, which the page alone knows: Trades' open offers, "Offers (4)". */
export type TabCounts = Readonly<Record<string, number>>;

/** The tabs of the section the page is in, and whether they sit inside its title plate (Home, Trades,
 *  Commissioner) or in a row under it (My team), where `banner`, if one shows, sits between the
 *  plate and the tabs. */
export type PageTabs = { tabs: (counts: TabCounts) => ReactNode; inPlate: boolean; banner?: ReactNode };

const PageTabsContext = createContext<PageTabs | null>(null);

/** Hands the page below its section's tabs; null in a section with none. */
export function PageTabsProvider({ held, children }: { held: PageTabs | null; children: ReactNode }) {
  return <PageTabsContext.Provider value={held}>{children}</PageTabsContext.Provider>;
}

export const usePageTabs = (): PageTabs | null => useContext(PageTabsContext);
