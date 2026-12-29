import { Link } from "@tanstack/react-router";
import { MY_TEAM_PATH } from "../frame/menu";
import { matchupLink } from "../matchup/paths";
import { NotFinal } from "../ui/match/NotFinal";
import { matchupLinkLabel } from "../matchup/words";
import { Panel } from "../ui/Panel";
import { Placeholder } from "../ui/Placeholder";
import { ownMatchupOf } from "./ownMatchup";
import type { LeagueHome } from "./seam";
import { gameweekShort, leagueAverageWords, MATCHUP_PANEL_TITLE, openMatchupLink, scoreToComeLabel, scoreWords, setLineupLink, startsWords } from "./words";

/** One side of the head-to-head: its name only, as the table panel shows its place and form
 *  (`spec/12` S12.65), level with the score's box whether or not the Not final tag hangs under it. */
function Side({ name, end }: { name: string; end: boolean }) {
  return <span className={`display-face flex min-h-11 items-center text-lead ${end ? "justify-end text-right" : ""}`}>{name}</span>;
}

/** Your matchup (docs/design/approved/home/1440.png): the reader's head-to-head this gameweek, his
 *  side first, the score once begun (an outline before), and until it begins,
 *  when it starts and Set line-up. Only for
 *  someone running a team in a head-to-head league with this gameweek drawn. */
export function YourMatchup({ home: { thisGameweek, table, yours } }: { home: LeagueHome }) {
  const own = ownMatchupOf({ thisGameweek, table });
  if (thisGameweek === null || own === null) return null;
  const { mine, fixture } = own;
  // His matches and his opponent's, by kickoff, one with no time yet left out.
  const starts = yours?.premierLeague.find(({ kickoff }) => kickoff !== null)?.kickoff ?? null;
  const home = fixture.team === mine.teamName;
  const opponent = home ? fixture.opponent : fixture.team;
  const points = fixture.points && (home ? fixture.points : { ...fixture.points, team: fixture.points.opponent, opponent: fixture.points.team });
  const { gameweek } = thisGameweek;
  const link = matchupLink(mine.teamId, gameweek);
  return (
    <Panel
      title={
        <>
          {MATCHUP_PANEL_TITLE} <span className="ml-1 font-normal text-soft">{gameweekShort(gameweek)}</span>
        </>
      }
      aside={
        <Link {...link} className="inline-flex min-h-tap items-center lg:min-h-0">
          {openMatchupLink}
        </Link>
      }
    >
      <div className="grid grid-cols-sides items-start gap-4 border-b border-panel-rule px-4 py-3">
        <Side name={mine.teamName} end={false} />
        {points === null ? (
          <Placeholder label={scoreToComeLabel} className="h-11 w-30" />
        ) : (
          <div className="flex flex-col items-center gap-1">
            <Link {...link} aria-label={matchupLinkLabel(scoreWords(points.team, points.opponent), mine.teamName, opponent, gameweek)} className="flex h-11 min-w-30 items-center justify-center border border-muted px-3 text-title font-bold text-figure">
              {scoreWords(points.team, points.opponent)}
            </Link>
            {points.provisional && <NotFinal className="text-soft" />}
          </div>
        )}
        <Side name={opponent ?? leagueAverageWords} end />
      </div>
      {points === null && (
        <div className="flex items-center gap-3 px-4 py-2">
          {starts !== null && <span className="text-soft">{startsWords(starts)}</span>}
          <Link to={MY_TEAM_PATH} className="action ml-auto">
            {setLineupLink}
          </Link>
        </div>
      )}
    </Panel>
  );
}
