import type { ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { GOALS } from "../../convex/stats/matchRecords";
import { gameweekShort } from "../shared/when/words";
import { Panel } from "../ui/Panel";
import { GuideTerm } from "../ui/GuideTerm";
import { TERM_ENTRIES } from "../guide/paths";
import { NotFinal } from "../ui/match/NotFinal";
import { CategoryLines, RoleWords, TotalLine } from "../ui/match/Breakdown";
import { opponentOf, pointsOf, scoreOf } from "./gameLog";
import type { PlayedMatch, PlayerCardSeam } from "./seam";
import { MatchName, OpponentName } from "./MatchName";
import {
  breakdownLabel,
  figureWords,
  liveWords,
  noFigureWords,
  notArrivedWords,
  overriddenWords,
  provisionalWords,
  roleLineLabel,
  rolePointsExplained,
  RULED_GOALS_LABEL,
  ruledGoalWords,
  STAT_POINTS_WORDS,
} from "./words";

/** Whose card it is, and where. */
type Whose = { leagueId: Id<"leagues">; playerCode: number; seam: Pick<PlayerCardSeam, "useRuledGoals"> };

/** How the assist stands of each of his goals in the match sent with no assister (spec/24 S24.18). */
function RuledGoals({ leagueId, playerCode, fixtureCode, seam }: Whose & { fixtureCode: number }) {
  const goals = seam.useRuledGoals(leagueId, playerCode, fixtureCode) ?? [];
  if (goals.length === 0) return null;
  return (
    <ul aria-label={RULED_GOALS_LABEL} className="border-t border-panel-rule px-3 py-2 text-soft">
      {goals.map(({ minute, assist }, index) => (
        <li key={index}>{ruledGoalWords(minute, assist)}</li>
      ))}
    </ul>
  );
}

/** The selected match's breakdown, at the top of the right column (the approved picture): its
 *  title with his points, a line for each category he earned or lost points in, saying why, the
 *  version it was scored under, where his team started him his stat points, then his role's and his
 *  team's instructions' points (spec/05), the Total his team got from him, and the league's
 *  override with its reason. `children` is what whoever runs the
 *  league does to it: the override (#32). */
export function MatchBreakdown({ match, shown, clubCode, children, ...whose }: Whose & { match: PlayedMatch; shown: number; clubCode: number; children?: ReactNode }) {
  const total = pointsOf(match, shown);
  const { override } = match;
  const score = scoreOf(match);
  // What his team got from him, the matchup's Total (SPEC.md's Glossary), where his role or his
  // team's instructions moved it; else his Total is his stat points alone (#5055).
  const forTeam = override === null && total !== null && (match.role !== undefined || (match.instructions?.length ?? 0) > 0) ? match.forTeam : undefined;
  return (
    <Panel
      title={
        opponentOf(match, clubCode) === null ? (
          <MatchName match={match} />
        ) : (
          // "GW8, LIV (A) 2–1".
          <>
            {match.gameweek !== null && `${gameweekShort(match.gameweek)}, `}
            <OpponentName match={match} clubCode={clubCode} />
            {score !== null && ` ${score}`}
          </>
        )
      }
      aside={
        total === null ? (
          <span title={notArrivedWords} className="text-muted">
            {noFigureWords}
          </span>
        ) : (
          <span className="font-bold text-figure">
            {match.provisional && (
              <NotFinal fallback={provisionalWords} className="mr-1 font-normal text-derived">
                {liveWords}
              </NotFinal>
            )}
            {figureWords(total)}
          </span>
        )
      }
    >
      {match.points[shown].total !== null && (
        <div aria-label={breakdownLabel(match.gameweek)}>
          <CategoryLines categories={match.points[shown].categories} version={match.version} ruled />
        </div>
      )}
      {(match.stats?.[GOALS] ?? 0) > 0 && <RuledGoals {...whose} fixtureCode={match.fixtureCode} />}
      {forTeam !== undefined && total !== null && <TotalLine label={STAT_POINTS_WORDS} points={total} className="border-t border-panel-rule px-3 py-2" />}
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
      {forTeam !== undefined &&
        (match.instructions ?? []).map((instruction) => (
          <p key={instruction.name} aria-label={instruction.name} className="border-t border-panel-rule px-3 py-2 text-soft">
            <RoleWords role={instruction} />
          </p>
        ))}
      {override === null && total !== null && <TotalLine points={forTeam ?? total} className="border-t border-panel-rule px-3 py-2" />}
      {override !== null && <p className="border-t border-panel-rule px-3 py-2 text-event">{overriddenWords(override.points, override.reason)}</p>}
      {children}
    </Panel>
  );
}
