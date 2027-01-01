import type { ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { PAGE_STACK, PageSection } from "../ui/Panel";
import { gameweekShort } from "./words";

/** The head on each of League home's tabs (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge
 *  it"): one title bar opening with the tabs the frame hands it, the league's name being in the menu
 *  just above and so read out alone; then `glance`, Overview's facts, or on the other tabs the
 *  `gameweek` under way, where the page has read it. `children` is the tab's own. */
export function HomeSection({ league, gameweek = null, glance, children }: { league: LeagueSummary; gameweek?: number | null; glance?: ReactNode; children: ReactNode }) {
  return (
    <PageSection
      title={league.name}
      titleShown={false}
      beside={glance}
      aside={gameweek !== null && <span className="self-center text-soft">{gameweekShort(gameweek)}</span>}
      className={PAGE_STACK}
    >
      {children}
    </PageSection>
  );
}
