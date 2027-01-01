import { createContext, useContext, type ReactNode } from "react";

// A menu section's tabs, handed by the frame to the page's own title plate (Panel.tsx's PageSection),
// which draws them where the section's approved pictures have them. So every state of a page, its
// loading, its "no team" and its error page too, holds its tabs in the one place.

/** How many a tab holds, by its path, which the page alone knows: Trades' open offers, "Offers (4)". */
export type TabCounts = Readonly<Record<string, number>>;

/** The tabs of the section the page is in, drawn with how many each holds. */
export type DrawTabs = (counts: TabCounts) => ReactNode;

const PageTabsContext = createContext<DrawTabs | null>(null);

/** Hands the page below its section's tabs; null in a section with none. */
export function PageTabsProvider({ tabs, children }: { tabs: DrawTabs | null; children: ReactNode }) {
  return <PageTabsContext.Provider value={tabs}>{children}</PageTabsContext.Provider>;
}

export const usePageTabs = (): DrawTabs | null => useContext(PageTabsContext);
