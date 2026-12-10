import type { ReactNode } from "react";
import { Panel } from "../ui/Panel";
import { GuideTerm } from "../ui/GuideTerm";
import { TERM_ENTRIES } from "../guide/paths";
import { CategoryLines, RoleWords, TotalLine } from "../shared/match/Breakdown";
import { opponentWords, pointsOf, scoreOf } from "./gameLog";
import type { PlayedMatch } from "./seam";
import { MatchName } from "./MatchName";
import { breakdownLabel, figureWords, liveWords, matchTitle, noFigureWords, notArrivedWords, overriddenWords, provisionalWords, roleLineLabel, rolePointsExplained } from "./words";

/** The selected match's breakdown, at the top of the right column (the approved picture): its
 *  title with his points, a line for each category he earned or lost points in, saying why, the
 *  version it was scored under, his role's points apart from his stat points where his team started
 *  him (spec/05), their total, and the league's override with its reason. `children` is what whoever runs the
 *  league does to it: the override (#32). */
export function MatchBreakdown({ match, shown, clubCode, children }: { match: PlayedMatch; shown: number; clubCode: number; children?: ReactNode }) {
  const opponent = opponentWords(match, clubCode);
  const total = pointsOf(match, shown);
  const { override } = match;
  return (
    <Panel
      title={opponent === null ? <MatchName match={match} /> : matchTitle(match.gameweek, opponent, scoreOf(match))}
      aside={
        total === null ? (
          <span title={notArrivedWords} className="text-muted">
            {noFigureWords}
          </span>
        ) : (
          <span className="font-bold text-figure">
            {match.provisional && (
              <GuideTerm entry={TERM_ENTRIES.notFinal} fallback={provisionalWords} className="mr-1 font-normal text-derived">
                {liveWords}
              </GuideTerm>
            )}
            {figureWords(total)}
          </span>
        )
      }
    >
      {match.points[shown].total !== null && (
        <div aria-label={breakdownLabel(match.gameweek)} className="px-3 py-2">
          <CategoryLines categories={match.points[shown].categories} version={match.version} />
        </div>
      )}
      {override === null && match.role !== undefined && match.points[shown].total !== null && (
        <>
          <p aria-label={roleLineLabel(match.role.name)} className="border-t border-panel-rule px-3 pt-2 text-soft">
            <RoleWords
              role={match.role}
              label={
                <GuideTerm entry={TERM_ENTRIES.rolePoints} className="text-inherit">
                  {roleLineLabel(match.role.name)}
                </GuideTerm>
              }
            />
          </p>
          <p className="px-3 pb-2 text-muted">{rolePointsExplained}</p>
        </>
      )}
      {override === null && total !== null && <TotalLine points={total} className="border-t border-panel-rule px-3 py-2" />}
      {override !== null && <p className="border-t border-panel-rule px-3 py-2 text-event">{overriddenWords(override.points, override.reason)}</p>}
      {children}
    </Panel>
  );
}
