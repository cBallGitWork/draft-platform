import { Loading, PAGE_STACK, PageSection } from "../ui/Panel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { TableSeam } from "../table/seam";
import { LeagueHeading } from "../leagues/LeagueLinks";
import { PatchNotesLink } from "../patches/PatchBanner";
import { Editor } from "./Editor";
import { ScoringPanels, type ScoringReads } from "./ScoringPanels";
import type { ScoringSeam } from "./seam";
import { fractionsReadWords, loadingWords, readOnlyWords, SCORING_TITLE, wholePointsReadWords } from "./words";

/** Player scoring (spec/14, Who owns it; #30, #354): the site's scoring categories in full names,
 *  each opened beside the list, read only by everyone in the league, the admin too: he edits them on
 *  his dashboard's Scoring tab (`S14.35`). It shows the set in force, never a waiting patch's (`S14.28`).
 *  A classic league's is classic's own set, read only, drawn as the Table page's Scoring tab draws it
 *  from what that tab reads (spec/22 `S22.27`). */
export function ScoringPage({ league, seam, table, patches }: { league: LeagueSummary; seam: ScoringSeam; table: TableSeam; patches: ScoringReads["patches"] }) {
  const view = seam.useScoring();
  const leagueTable = table.useLeagueTable(league.leagueId);
  return (
    <div className={PAGE_STACK}>
      <PageSection title={SCORING_TITLE} aside={<PatchNotesLink />} className="bg-panel">
        <LeagueHeading name={league.name} />
      </PageSection>
      {view === undefined || leagueTable === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : leagueTable.classic === true ? (
        <ScoringPanels reads={{ scoring: seam, patches }} classic />
      ) : (
        <Editor
          view={{ ...view, part: view.inForce }}
          save={seam.save}
          readOnly={
            <div className="px-3 py-2">
              <p>{view.inForce.wholePointsOnly ? wholePointsReadWords : fractionsReadWords}</p>
              <p className="text-muted">{readOnlyWords}</p>
            </div>
          }
        />
      )}
    </div>
  );
}
