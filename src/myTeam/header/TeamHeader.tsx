import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { teamPaintOf } from "../../../convex/shared/teamColours";
import { gameModeOf, type GameMode } from "../../../convex/rules/gameMode";
import { BYE } from "../../../convex/table/teamGames";
import { matchupLink } from "../../matchup/paths";
import { useMinute } from "../../shared/useMinute";
import { NextGlyph } from "../../ui/MoreLink";
import { PageSection } from "../../ui/Panel";
import { menuGlyph } from "../../shared/controls/words";
import type { LeagueTable } from "../../table/seam";
import type { MyTeamSeam } from "../seam";
import { AutoTeamSwitch } from "./AutoTeamSwitch";
import { FormChips } from "../../ui/FormChips";
import { gamesIn, standingOf, type Standing, type TeamGame } from "./teamStanding";
import {
  againstWords,
  autoTeamHead,
  awardLong,
  awardsHead,
  awardWords,
  countdownWords,
  deadlineHead,
  formHead,
  gameweekShort,
  lastGameWords,
  liveWords,
  meterListLabel,
  noDeadlineWords,
  noFigureWords,
  opponentOfWords,
  pickOpponentLabel,
  moreAwardsWords,
  placeWords,
  pointsShort,
  tableHead,
  versusWords,
  whenWords,
} from "./words";

// My team's header band, one on every My team tab (the approved Tactics picture; FM's team meters
// across the header): the team's name on its header in its colours (S12.25), then the next deadline and its
// countdown, the opponent then, the last result, the form, the table place, its awards and the auto team's
// switch (AutoTeamSwitch.tsx, the approved auto-team picture). Each reading shows
// once its data has loaded, and only where the league has it: no opponent or form in total points.
// While the table loads its readings wait.
// The Tactics and Squad tabs both wrap their page in it.

/** A tab's page under My team's header band: `children` is the tab's own. */
export function TeamPage({ league, teamName, seam, children }: { league: LeagueSummary; teamName: string; seam: MyTeamSeam; children?: ReactNode }) {
  return (
    <PageSection
      title={teamName}
      paint={teamPaintOf(league.teamColours)}
      aside={
        <div role="group" aria-label={meterListLabel} className="flex">
          <TeamMeters league={league} teamName={teamName} seam={seam} />
        </div>
      }
    >
      {children}
    </PageSection>
  );
}

/** One reading: its head over its value, ruled off from the one before the band's whole height. `className` is its room in
 *  the band where it isn't the rest's. */
function Meter({ head, className = "px-3", children }: { head: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`flex flex-col border-l border-plate-rule py-1 ${className}`}>
      <dt className="text-soft one-ink:text-inherit">{head}</dt>
      <dd className="text-lead font-semibold">{children}</dd>
    </div>
  );
}

/** How many awards the reading lists, so a team that has won many doesn't grow the band (#2739;
 *  Craig, 19 Nov 2026: "Cap it"). */
export const AWARDS_SHOWN = 3;

/** The awards a team has won, oldest first, as a reading on its plate (S09.8): nothing until it
 *  has one. Past AWARDS_SHOWN it lists the newest, over an "and 4 more" that opens the full list
 *  in place. The band's and another team's page's. */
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
  // Until the draft is done too, its Tactics shut (S05.106).
  const ahead = tactics === undefined || tactics.kind === "seasonOver" ? null : tactics;
  const standing = table ? standingOf(table, teamName) : null;
  const next = ahead !== null && table ? gamesIn(table, teamName, ahead.gameweek) : [];
  const mode = table ? gameModeOf(table) : null;
  const headToHead = mode?.hasMatchups ?? false;
  return (
    <dl className="relative flex flex-wrap items-stretch">
      {ahead !== null && (
        <Meter head={deadlineHead(ahead.gameweek)}>
          {ahead.deadline === null ? (
            <span title={noDeadlineWords(ahead.gameweek)} className="text-muted one-ink:text-inherit">
              {noFigureWords}
            </span>
          ) : (
            <>
              {whenWords(ahead.deadline)} <span className="text-derived one-ink:text-inherit">{countdownWords(ahead.deadline - now)}</span>
            </>
          )}
        </Meter>
      )}
      {ahead !== null && headToHead && standing !== null && table && <OpponentMeter games={next} teamId={standing.teamId} table={table} />}
      {standing !== null && mode !== null && <LastMeter standing={standing} mode={mode} />}
      {standing !== null && headToHead && (
        <Meter head={formHead}>
          <FormChips form={standing.form} live={standing.formLive} />
        </Meter>
      )}
      {standing !== null && (
        <Meter head={tableHead}>
          {placeWords(standing.place)}, <span className="text-figure one-ink:text-inherit">{pointsShort(standing.points)}</span>
        </Meter>
      )}
      <AwardsMeter months={awards} />
      {/* To the band's edge, past its padding, and lit while its panel hangs from it. */}
      <Meter head={autoTeamHead} className="-mr-4 pr-7 pl-3 has-aria-expanded:bg-current/10">
        <AutoTeamSwitch league={league} seam={seam} />
      </Meter>
    </dl>
  );
}

/** The team's opponent in the gameweek, its name opening the matchup, with its place, points and
 *  form (the approved Tactics picture; spec/05, What the pitch shows): "—" where it has none, before
 *  the fixtures are drawn. In a gameweek of two games "v, 1 of 2" picks which one shows (Craig,
 *  2 Dec 2026: "we can use a dropdown"). */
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
      <span className="flex flex-wrap items-center gap-x-3">
        <OpponentLink game={game} teamId={teamId} />
        {opponent !== null && (
          <>
            <span>
              {placeWords(opponent.place)}, <span className="text-figure one-ink:text-inherit">{pointsShort(opponent.points)}</span>
            </span>
            <FormChips form={opponent.form} live={opponent.formLive} />
          </>
        )}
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
    <Link {...matchupLink(teamId, game.gameweek, game.game)} className="inline-flex min-h-tap items-center gap-1 display-face one-ink:text-inherit lg:min-h-0">
      {name}
      <NextGlyph arrow />
    </Link>
  );
}

/** The last gameweek: the head-to-head result, live or final, or the points in total points. */
function LastMeter({ standing: { last, lastPoints }, mode }: { standing: Standing; mode: GameMode }) {
  if (mode.hasMatchups) {
    if (last?.score == null) return null;
    return (
      <Meter head={gameweekShort(last.gameweek)}>
        {lastGameWords({ ...last, score: last.score }, mode)}
        {last.score.provisional && <span className="ml-1 text-derived one-ink:text-inherit">{liveWords}</span>}
      </Meter>
    );
  }
  if (lastPoints === null) return null;
  return (
    <Meter head={gameweekShort(lastPoints.gameweek)}>
      <span className="text-figure one-ink:text-inherit">{pointsShort(lastPoints.points)}</span>
      {lastPoints.provisional && <span className="ml-1 text-derived one-ink:text-inherit">{liveWords}</span>}
    </Meter>
  );
}
