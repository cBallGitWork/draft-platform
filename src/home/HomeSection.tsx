import type { ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { PAGE_STACK, PageSection } from "../ui/Panel";
import { gameweekShort } from "./words";

/** The head on each of League home's tabs, as their approved pictures draw it: the league's title
 *  plate, with the gameweek under way where the page has read it, then the tabs the frame hands
 *  it; `children` is the tab's own. */
export function HomeSection({ league, gameweek = null, children }: { league: LeagueSummary; gameweek?: number | null; children: ReactNode }) {
  const title = (
    <>
      {league.name}
      {/* Said again in the strip's first box, so read once. */}
      {gameweek !== null && (
        <span aria-hidden="true" className="ml-4 text-lead font-normal text-soft">
          {gameweekShort(gameweek)}
        </span>
      )}
    </>
  );
  return (
    <PageSection small title={title} className={PAGE_STACK}>
      {children}
    </PageSection>
  );
}
