import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { TeamOverrides } from "../ui/TeamOverride";
import { OVERRIDE_TOTAL_TITLE } from "../shared/match/words";
import { tenthsFigure } from "../shared/figures";
import { GameweekStepper } from "../ui/GameweekStepper";
import { Panel } from "../ui/Panel";
import { TeamLink } from "../myTeam/TeamLink";
import type { LeagueTable, TableScreenSeam } from "./seam";
import { overrideTeamsLabel } from "./words";

/** A total points league has no matchups, so whoever runs it overrides a team's gameweek total
 *  here, beside the table (spec/14 S14.46): ◄ GW ► over the gameweeks scored, opening on the
 *  latest, then each team, its name opening it (S12.68), with its points in it and the matchup's own control. None until a
 *  gameweek is scored. */
export function TotalOverridePanel({ league, seam, leagueTable }: { league: LeagueSummary; seam: TableScreenSeam; leagueTable: LeagueTable }) {
  const { results, overridden = [] } = leagueTable;
  const [chosen, choose] = useState<number | null>(null);
  if (results.length === 0) return null;
  // The list is live, so the chosen place is held inside it.
  const index = Math.min(chosen ?? results.length - 1, results.length - 1);
  const { gameweek, teams } = results[index];
  const pointsOf = new Map(teams.map((team) => [team.teamId, team.points]));
  const aside = (
    <div className="-mr-3 ml-auto">
      <GameweekStepper gameweek={gameweek} hasPrevious={index > 0} hasNext={index < results.length - 1} onPrevious={() => choose(index - 1)} onNext={() => choose(index + 1)} />
    </div>
  );
  return (
    <Panel title={OVERRIDE_TOTAL_TITLE} aside={aside}>
      {/* Keyed by the gameweek, so stepping shuts a form opened on another. */}
      <TeamOverrides
        key={gameweek}
        leagueId={league.leagueId}
        gameweek={gameweek}
        seam={seam}
        layout={(controlOf) => (
          <ul aria-label={overrideTeamsLabel(gameweek)}>
            {leagueTable.table.map(({ teamId, teamName }) => (
              <li key={teamId} className="flex min-h-row items-center gap-3 border-b border-panel-rule px-3">
                <span className="grow font-semibold text-lead">
                  <TeamLink leagueId={league.leagueId} teamId={teamId}>
                    {teamName}
                  </TeamLink>
                </span>
                <span className="text-figure">{tenthsFigure(pointsOf.get(teamId) ?? 0)}</span>
                {controlOf({ teamId, teamName, overridden: overridden.some((each) => each.gameweek === gameweek && each.teamId === teamId) })}
              </li>
            ))}
          </ul>
        )}
      />
    </Panel>
  );
}
