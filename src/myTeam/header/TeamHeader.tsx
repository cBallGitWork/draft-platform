import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { teamPaintOf } from "../../../convex/shared/teamColours";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { BYE } from "../../../convex/table/teamGames";
import { MY_TEAM_SETTINGS_PATH } from "../../frame/menu";
import { matchupLink } from "../../matchup/paths";
import { useMinute } from "../../shared/useMinute";
import { NextGlyph } from "../../ui/MoreLink";
import { PageSection } from "../../ui/Panel";
import { menuGlyph } from "../../shared/controls/words";
import type { LeagueTable } from "../../table/seam";
import type { MyTeamSeam } from "../seam";
import { gamesIn, standingOf, type Standing, type TeamGame } from "./teamStanding";
import {
  againstWords,
  autoTeamHead,
  autoTeamStateWords,
  awardLong,
  awardsHead,
  awardWords,
  awayModeHoverWords,
  countdownWords,
  deadlineHead,
  meterListLabel,
  noDeadlineWords,
  noFigureWords,
  opponentOfWords,
  pickOpponentLabel,
  moreAwardsWords,
  placeWords,
  versusWords,
  whenWords,
} from "./words";

// My team's title bar, one on every My team tab, in the team's colours (S12.25): its name, the
// section's tabs, the scoring notice, then the next deadline and its countdown, the opponent then
// and its place, the awards the team has won and, while it is on, Away mode, opening its switch on
// the Settings tab (spec/12 S12.85; Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it").
// Each reading shows once its data has loaded, and only where the league has it: no opponent in
// total points.

/** A tab's page under My team's title bar: `children` is the tab's own. */
export function TeamPage({ league, teamName, seam, children }: { league: LeagueSummary; teamName: string; seam: MyTeamSeam; children?: ReactNode }) {
  return (
    <PageSection
      title={teamName}
      paint={teamPaintOf(league.teamColours)}
      aside={
        <div role="group" aria-label={meterListLabel} className="ml-auto flex min-w-0 max-lg:-ml-3">
          <TeamMeters league={league} teamName={teamName} seam={seam} />
        </div>
      }
    >
      {children}
    </PageSection>
  );
}

/** One reading: its head over its value, ruled off from the one before the bar's whole height. */
function Meter({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col border-l border-plate-rule px-3 py-1 lg:last:pr-0">
      <dt className="text-soft one-ink:text-inherit">{head}</dt>
      <dd className="text-lead font-semibold">{children}</dd>
    </div>
  );
}

/** How many awards the reading lists, so a team that has won many doesn't grow the bar (#2739;
 *  Craig, 19 Nov 2026: "Cap it"). */
export const AWARDS_SHOWN = 3;

/** The awards a team has won, oldest first, as a reading on its plate (S09.8): nothing until it
 *  has one. Past AWARDS_SHOWN it lists the newest, over an "and 4 more" that opens the full list
 *  in place. My team's title bar's and another team's page's. */
export function AwardsMeter({ months }: { months: readonly string[] | undefined }) {
  const [open, setOpen] = useState(false);
  if (months === undefined || months.length === 0) return null;
  const more = open ? 0 : Math.max(months.length - AWARDS_SHOWN, 0);
  return (
    <Meter head={awardsHead}>
      <span className="flex flex-col">
        {months.slice(more).map((month) => (
          <span key={month} title={awardLong(month)}>
            {awardWords(month)}
          </span>
        ))}
        {more > 0 && (
          <button type="button" onClick={() => setOpen(true)} className="min-h-tap text-left text-soft one-ink:text-inherit lg:min-h-0">
            {moreAwardsWords(more)}
          </button>
        )}
      </span>
    </Meter>
  );
}

function TeamMeters({ league, teamName, seam }: { league: LeagueSummary; teamName: string; seam: MyTeamSeam }) {
  const now = useMinute();
  const tactics = seam.useTactics(league.leagueId, now);
  const table = seam.useLeagueTable(league.leagueId);
  const awards = seam.useMyAwards(league.leagueId);
  const awayMode = seam.useMyAutoTeam(league.leagueId);
  // Until the draft is done too, its Tactics shut (S05.106).
  const ahead = tactics === undefined || tactics.kind === "seasonOver" ? null : tactics;
  const standing = table ? standingOf(table, teamName) : null;
  const next = ahead !== null && table ? gamesIn(table, teamName, ahead.gameweek) : [];
  const headToHead = table ? gameModeOf(table).hasMatchups : false;
  return (
    <dl className="flex min-w-0 flex-wrap items-stretch lg:flex-nowrap">
      {ahead !== null && (
        <Meter head={deadlineHead(ahead.gameweek)}>
          {ahead.deadline === null ? (
            <span title={noDeadlineWords(ahead.gameweek)} className="text-muted one-ink:text-inherit">
              {noFigureWords}
            </span>
          ) : (
            <span className="whitespace-nowrap">
              {whenWords(ahead.deadline)} <span className="text-derived one-ink:text-inherit">{countdownWords(ahead.deadline - now)}</span>
            </span>
          )}
        </Meter>
      )}
      {ahead !== null && headToHead && standing !== null && table && <OpponentMeter games={next} teamId={standing.teamId} table={table} />}
      <AwardsMeter months={awards} />
      {awayMode?.on === true && (
        <Meter head={autoTeamHead}>
          <Link to={MY_TEAM_SETTINGS_PATH} title={awayModeHoverWords} className="inline-flex min-h-tap min-w-tap items-center gap-1 font-bold whitespace-nowrap text-event one-ink:text-inherit lg:min-h-0 lg:min-w-0">
            {autoTeamStateWords(awayMode)}
            <NextGlyph arrow />
          </Link>
        </Meter>
      )}
    </dl>
  );
}

/** The team's opponent in the gameweek, its name opening the matchup, with its place: "—" where it
 *  has none, before the fixtures are drawn. Its name gives way where the bar is tight, whole on
 *  hover. In a gameweek of two games "v, 1 of 2" picks which one shows (Craig, 2 Dec 2026: "we can
 *  use a dropdown"). */
function OpponentMeter({ games, teamId, table }: { games: readonly TeamGame[]; teamId: Standing["teamId"]; table: LeagueTable }) {
  const [chosen, setChosen] = useState(0);
  const shown = chosen < games.length ? chosen : 0;
  const game = games[shown];
  if (game === undefined) {
    return (
      <Meter head={versusWords}>
        <span className="text-muted one-ink:text-inherit">{noFigureWords}</span>
      </Meter>
    );
  }
  const opponent = game.against.kind === "team" ? standingOf(table, game.against.team) : null;
  return (
    <Meter head={games.length === 1 ? versusWords : <OpponentPicker games={games} shown={shown} onPick={setChosen} />}>
      <span className="flex min-w-0 items-center gap-x-2">
        <OpponentLink game={game} teamId={teamId} />
        {opponent !== null && <span>{placeWords(opponent.place)}</span>}
      </span>
    </Meter>
  );
}

/** "v, 1 of 2 ▾": the browser's own list of the gameweek's opponents, laid clear over the words. */
function OpponentPicker({ games, shown, onPick }: { games: readonly TeamGame[]; shown: number; onPick(index: number): void }) {
  const words = opponentOfWords(shown + 1, games.length);
  return (
    <span className="relative inline-flex min-h-tap items-center gap-1 has-focus-visible:[outline:var(--focus-ring)] has-focus-visible:outline-offset-(--focus-ring-offset) lg:min-h-0">
      <span aria-hidden="true">
        {words} {menuGlyph}
      </span>
      <select aria-label={pickOpponentLabel(words)} value={shown} onChange={(event) => onPick(Number(event.target.value))} className="absolute inset-0 w-full cursor-pointer bg-panel-solid text-fact opacity-0">
        {games.map(({ against }, index) => (
          <option key={index} value={index}>
            {againstWords(against)}
          </option>
        ))}
      </select>
    </span>
  );
}

/** The opponent in the gameweek, as a link to the team's matchup, in the second face (plate.md,
 *  Type); a bye has none. */
function OpponentLink({ game, teamId }: { game: TeamGame; teamId: Standing["teamId"] }) {
  const name = againstWords(game.against);
  if (game.against.kind === BYE) return <span className="text-muted one-ink:text-inherit">{name}</span>;
  return (
    <Link {...matchupLink(teamId, game.gameweek, game.game)} className="inline-flex min-h-tap min-w-0 items-center gap-1 display-face one-ink:text-inherit lg:min-h-0">
      <span title={name} className="min-w-0 truncate">
        {name}
      </span>
      <NextGlyph arrow />
    </Link>
  );
}
