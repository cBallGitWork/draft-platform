import { Link } from "@tanstack/react-router";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { DateBlock } from "../mail/DateBlock";
import { matchupLink } from "../matchup/paths";
import { Loading, PAGE_STACK, PageSection, PanelNote } from "../ui/Panel";
import { FoldingPanel } from "./FoldingPanel";
import { PanelLink } from "./PanelLink";
import { recapLink } from "./paths";
import type { HomeSeam, Recap } from "./seam";
import {
  backHomeLink,
  changedMatchupLink,
  latestRecapTitle,
  loadingRecapWords,
  noRecapWords,
  noRecapYetWords,
  readRecapLink,
  recapTitle,
  scoreChangedWords,
} from "./words";
import { HOME_PATH } from "../frame/menu";

// League home's weekly recap (spec/12, League home; #387): its panel on the home, a few lines and
// Read the recap, and the page that opens, the recap whole. Under each, once a score has changed
// since it was written, a line saying so links to that matchup (Craig, 6 Nov 2026); a total points
// league has no matchups, so its line has no link (#4167).

/** The line under the recap once a score has changed since it was written; nothing before. */
function ScoreChanged({ recap }: { recap: Recap }) {
  if (recap.changedTeamId === null) return null;
  return (
    <p className="flex flex-wrap items-baseline gap-2 px-3 pt-2 text-muted">
      {scoreChangedWords}
      {recap.hasMatchups && (
        <Link {...matchupLink(recap.changedTeamId, recap.gameweek)} className="min-h-tap text-body">
          {changedMatchupLink}
        </Link>
      )}
    </p>
  );
}

/** The recap on League home: its opening lines, and Read the recap. */
export function RecapPanel({ recap }: { recap: Recap }) {
  return (
    <FoldingPanel title={recapTitle(recap.gameweek)}>
      <p className="line-clamp-4 whitespace-pre-line px-3 pt-2">{recap.text}</p>
      <ScoreChanged recap={recap} />
      <PanelLink {...recapLink(recap.gameweek)}>{readRecapLink}</PanelLink>
    </FoldingPanel>
  );
}

/** Read the recap's page: the league's recap of the gameweek, whole, dated; with no gameweek named,
 *  or one with no recap yet, its latest (#1967, UI-061), titled with its own gameweek. */
export function RecapPage({ league, seam, gameweek }: { league: LeagueSummary; seam: HomeSeam; gameweek: number | undefined }) {
  const recap = seam.useRecap(league.leagueId, gameweek);
  const shownGameweek = recap?.gameweek ?? gameweek;
  return (
    <PageSection title={shownGameweek === undefined ? latestRecapTitle : recapTitle(shownGameweek)} className={PAGE_STACK}>
      <div className="bg-panel">
        {recap === undefined ? (
          <Loading>{loadingRecapWords}</Loading>
        ) : recap === null ? (
          <PanelNote>{gameweek === undefined ? noRecapYetWords : noRecapWords(gameweek)}</PanelNote>
        ) : (
          <article className="flex flex-col items-start gap-1 px-3 pt-2">
            <DateBlock at={recap.writtenAt} />
            <p className="whitespace-pre-line">{recap.text}</p>
          </article>
        )}
        {recap && <ScoreChanged recap={recap} />}
        <PanelLink to={HOME_PATH}>{backHomeLink}</PanelLink>
      </div>
    </PageSection>
  );
}
