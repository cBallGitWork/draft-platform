import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { isLocked } from "../../convex/gameweeks/deadline";
import { thisGameweekAt } from "../../convex/gameweeks/nextGameweek";
import { FEWEST_TO_DRAW, LEAGUE_AVERAGE } from "../../convex/table/roundRobin";
import { useChange } from "../shared/useChange";
import { useMinute } from "../shared/useMinute";
import { GameweekStepper } from "../ui/GameweekStepper";
import { Panel, PANEL_BODY, PanelNote, Problem } from "../ui/Panel";
import { MatchupLink } from "../matchup/MatchupLink";
import { TeamLink } from "../myTeam/TeamLink";
import type { LeagueTable, PickedSide, Side, TableScreenSeam } from "./seam";
import {
  byeWords,
  cancelWords,
  editingWords,
  FIXTURES_TITLE,
  fixturesListLabel,
  leagueAverageWords,
  leagueGamesHead,
  liveWords,
  noGameweeksWords,
  pickAnotherWords,
  pickSideLabel,
  saveSwapWords,
  tooFewTeamsWords,
  yourTeamWords,
} from "./words";

type Gameweek = LeagueTable["gameweeks"][number];
type Fixture = Gameweek["fixtures"][number];

/** The league's head-to-head fixtures, a gameweek at a time under CM's ◄ GW ► stepper on the
 *  panel's plate, or why it has none; the reader's own game has the cyan edge (the approved
 *  picture). A total-points league has no Fixtures panel at all. */
export function FixturesPanel({ league, seam, leagueTable }: { league: LeagueSummary; seam: TableScreenSeam; leagueTable: LeagueTable }) {
  const { gameweeks, table } = leagueTable;
  if (gameweeks.length === 0) {
    return (
      <Panel title={FIXTURES_TITLE}>
        <PanelNote>{table.length < FEWEST_TO_DRAW ? tooFewTeamsWords : noGameweeksWords}</PanelNote>
      </Panel>
    );
  }
  return <GameweekFixtures league={league} seam={seam} leagueTable={leagueTable} />;
}

/** Where the matchups open: the gameweek being played, or the one just finished, as League home and
 *  the matchup do (`thisGameweekAt`), so they show the gameweek the table counts up to; the first
 *  before any has begun. */
const openingIndex = (gameweeks: readonly Gameweek[], now: number) => gameweeks.findIndex(({ gameweek }) => gameweek === thisGameweekAt(gameweeks, now));

/** A side picked to swap: the game it is in, by its place in the gameweek's list, and the side. */
type Pick = { game: number } & PickedSide;

/** One gameweek's fixtures under their League head, the stepper over the gameweeks the league
 *  plays, and Live on the plate while any of the gameweek's points may still move. The
 *  commissioner edits a gameweek not yet begun (spec/09, Fixture edits; the approved auto-team
 *  picture): each side is a button, a side picked then one in another game, and Save swap moves
 *  them between their games. */
function GameweekFixtures({ league, seam, leagueTable: { gameweeks, results } }: { league: LeagueSummary; seam: TableScreenSeam; leagueTable: LeagueTable }) {
  const now = useMinute();
  const [chosen, choose] = useState(() => openingIndex(gameweeks, Date.now()));
  const [picks, setPicks] = useState<Pick[]>([]);
  const change = useChange();
  const fixtureSwap = seam.useFixtureSwap();
  // The list is live: unticking a gameweek can shorten it under the stepper, so the chosen index is held inside it (it keeps a place in the list, not a gameweek number).
  const index = Math.min(chosen, gameweeks.length - 1);
  const { gameweek, deadline, fixtures, byes } = gameweeks[index];
  const live = results.some((result) => result.gameweek === gameweek && result.teams.some((team) => team.provisional));
  const editable = league.powers.runs && !isLocked(deadline, now);
  const editing = editable && picks.length > 0;
  const mine = league.teamName;

  const cancel = () => {
    setPicks([]);
    change.clear();
  };
  const step = (to: number) => {
    cancel();
    choose(to);
  };
  /** A side tapped: picked, or unpicked if it was; one in the first pick's game takes its place. */
  const tap = (pick: Pick) => {
    change.clear();
    const held = picks.filter((each) => each.game !== pick.game);
    const again = picks.some((each) => each.game === pick.game && each.moves === pick.moves);
    setPicks(again ? held : [...held, pick].slice(-2));
  };
  const save = async () => {
    const [one, other] = picks;
    if (await change.run(() => fixtureSwap.swap(league.leagueId, gameweek, { moves: one.moves, against: one.against }, { moves: other.moves, against: other.against }))) setPicks([]);
  };

  const aside = (
    <div className="ml-3 flex grow items-center">
      {live && <span className="text-event">{liveWords}</span>}
      <div className="-mr-3 ml-auto">
        <GameweekStepper
          gameweek={gameweek}
          hasPrevious={index > 0}
          hasNext={index < gameweeks.length - 1}
          onPrevious={() => step(index - 1)}
          onNext={() => step(index + 1)}
        />
      </div>
    </div>
  );
  const title = (
    <>
      {FIXTURES_TITLE}
      {editing && <span className="ml-3 font-normal text-event">{editingWords}</span>}
    </>
  );
  return (
    <Panel title={title} aside={aside}>
      <h4 className="bg-head px-3 font-semibold text-ground">{leagueGamesHead}</h4>
      <ul aria-label={fixturesListLabel(gameweek)}>
        {fixtures.map((fixture, game) => {
          const { team, opponent } = fixture;
          const ours = mine !== null && (team === mine || opponent === mine);
          const sides = sidesOf(fixture);
          const names = [team, opponent ?? leagueAverageWords] as const;
          const sideAt = (at: 0 | 1) =>
            editable ? (
              <SideButton name={names[at]} home={at === 0} picked={picks.some((each) => each.game === game && each.moves === sides[at])} onTap={() => tap({ game, moves: sides[at], against: sides[1 - at] })} />
            ) : (
              <SideName leagueId={league.leagueId} name={names[at]} home={at === 0} side={sides[at]} />
            );
          return (
            <li key={game} aria-current={ours || undefined} className={`grid items-center border-b border-panel-rule px-3 ${editable ? SWAP_ROW : GAME_ROW}`}>
              {ours && <span className="sr-only">{yourTeamWords}: </span>}
              {sideAt(0)}
              <MatchupLink teamId={fixture.teamId} team={team} opponent={opponent} gameweek={gameweek} game={fixture.game} points={fixture.points} />
              {sideAt(1)}
            </li>
          );
        })}
      </ul>
      {byes.length > 0 && <p className="px-3 py-2">{byeWords(byes)}</p>}
      {editing && (
        <div className={PANEL_BODY}>
          <p className="text-soft">{pickAnotherWords}</p>
          <Problem problem={change.problem} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={cancel} className={`secondary-action ${DESK_BUTTON}`}>
              {cancelWords}
            </button>
            <button type="button" disabled={picks.length < 2 || change.busy} onClick={() => void save()} className={`${picks.length < 2 ? "action-idle" : "action"} ${DESK_BUTTON}`}>
              {saveSwapWords}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}

/** A game's two sides, the team first: the opponent is the league's average where it has no id. */
const sidesOf = ({ teamId, opponentId }: Fixture): [Side, Side] => [teamId, opponentId ?? LEAGUE_AVERAGE];

/** A game's row: the reader's own lit, with the cyan edge (the approved picture). */
const GAME_ROW = "min-h-row grid-cols-fixture-row gap-3 aria-current:bg-row-lit aria-current:shadow-current-edge";
/** The row while its sides are buttons: the cyan edge is the picked side's alone, as drawn. */
const SWAP_ROW = "grid-cols-swap-row gap-2 py-1.5";
/** The swap's buttons at the picture's 32px on the desk. */
const DESK_BUTTON = "text-data lg:min-h-8";

/** A side's name on one line, the home side's up against the score; one too long for its half is
 *  cut short, whole on hover, and on a phone, which has no hover, it wraps. A team's opens its team
 *  (S12.68); the league's average is no team, so it is drawn as a reading, never a link. */
function SideName({ leagueId, name, home, side }: { leagueId: string; name: string; home: boolean; side: Side }) {
  const isTeam = side !== LEAGUE_AVERAGE;
  return (
    <span title={name} className={`min-w-0 wrap-break-word lg:truncate ${home ? "text-right" : ""} ${isTeam ? "font-semibold" : "text-derived"}`}>
      {isTeam ? (
        // Inline on the desk, so a name too long for its half is cut short with the dots.
        <TeamLink leagueId={leagueId} teamId={side} className="lg:inline">
          {name}
        </TeamLink>
      ) : (
        name
      )}
    </span>
  );
}

/** A side as a button while the commissioner edits, its name on one line towards the middle; the one
 *  picked is dark with a cyan edge (the approved auto-team picture). */
function SideButton({ name, picked, home, onTap }: { name: string; picked: boolean; home: boolean; onTap: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={pickSideLabel(name)}
      title={name}
      onClick={onTap}
      className={`secondary-action w-full min-w-0 px-2 ${DESK_BUTTON} aria-pressed:border-derived aria-pressed:bg-ground aria-pressed:inset-ring aria-pressed:inset-ring-derived ${home ? "justify-end" : ""}`}
    >
      <span className="min-w-0 wrap-break-word lg:truncate">{name}</span>
    </button>
  );
}
