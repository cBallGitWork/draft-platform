import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { MatchupSide } from "../../convex/matchup/matchupShape";
import { BYE, FIRST_GAME } from "../../convex/table/teamGames";
import type { Matchup } from "./seam";
import { matchupLink } from "./paths";
import { onPitch } from "./SidePitch";
import { tacticsOf } from "./tactics";
import { inTenths } from "../../convex/scoring/values";
import { matchupColours, sidePaintOf, type TeamColour } from "../../convex/shared/teamColours";
import { Status, TEXT_INKS } from "../ui/Panel";
import { PageNotice } from "../ui/pageNotice";
import { TeamLink } from "../myTeam/TeamLink";
import { useDesk } from "../shared/useRevealOnPhone";
import { NotFinal } from "../ui/match/NotFinal";
import { listSeparator } from "../shared/words";
import {
  figureWords,
  finalWords,
  GAME_SWITCH_LABEL,
  gameSwitchWords,
  gameweekShort,
  gameweekWords,
  livePointsDelayedWords,
  countsMenOn,
  needWords,
  nextGlyph,
  nextLabel,
  previousGlyph,
  previousLabel,
  SCORE_LABEL,
  scoreWords,
  sideName,
  standingWords,
  tacticsInScoreWords,
  tacticsWords,
  versusWords,
} from "./words";

// The matchup's head (spec/10, The matchup, as a live match), as the approved picture draws it:
// CM's ◄ GW ► stepper, then both team names, each in towards the score with how many of its men have
// played, are live and are still to play, and the totals between them as two big figure plates, "Provisional" or
// "Final" under them beside what the manager needs (S10.34), and the game switch under that in a league with more than one game a
// gameweek. Whoever runs the league has Override total under each name (spec/14 S14.6; #903).

export type HeadToHead = Extract<Matchup, { kind: "headToHead" }>;
type FixtureOpponent = Extract<HeadToHead["game"], { kind: "notBegun" }>["opponent"];

const switchClasses = "flex min-h-tap items-center px-3 font-semibold no-underline lg:min-h-bar-control";

/** In a league playing more than one game a gameweek, the switch under the score between the
 *  team's games in it, each a link to that game, the one shown current (Craig, 6 Nov 2026, #521).
 *  Nothing with one game. */
export function GameSwitch({ matchup: { teamId, games, gameNumber }, gameweek }: { matchup: HeadToHead; gameweek: number }) {
  if (games.length < 2) return null;
  return (
    <nav aria-label={GAME_SWITCH_LABEL} className="flex flex-wrap justify-center">
      {games.map((against, index) => {
        const number = FIRST_GAME + index;
        const words = gameSwitchWords(number, against.kind === BYE ? null : sideName(against));
        return number === gameNumber ? (
          <span key={number} aria-current="page" className={`${switchClasses} bg-name-plate text-fact shadow-subtab-active`}>
            {words}
          </span>
        ) : (
          <Link key={number} {...matchupLink(teamId, gameweek, number)} className={`${switchClasses} text-soft hover:text-fact`}>
            {words}
          </Link>
        );
      })}
    </nav>
  );
}

const stepClasses = "flex min-w-tap items-center justify-center text-lead font-bold lg:min-w-subtab";

/** The gameweek's keys with the scoring notice, if one shows, under them (Craig, 1 Jan 2027: the page
 *  has no title bar to hold it). */
export function Stepper(shown: { matchup: HeadToHead; gameweek: number }) {
  return (
    <div className="flex flex-col gap-1 lg:items-start">
      <GameweekKeys {...shown} />
      <PageNotice opensFrom="left" className="max-lg:self-start" />
    </div>
  );
}

/** CM's ◄ GW ► stepper over the gameweeks the team plays, each arrow a link to that gameweek's
 *  matchup: three keys, ruled apart (the approved picture). */
function GameweekKeys({ matchup: { teamId, gameweeks }, gameweek }: { matchup: HeadToHead; gameweek: number }) {
  const index = gameweeks.indexOf(gameweek);
  const step = (to: number | undefined, label: string, glyph: string) =>
    to === undefined ? (
      <span aria-hidden="true" className={`${stepClasses} text-muted`}>
        {glyph}
      </span>
    ) : (
      <Link {...matchupLink(teamId, to)} aria-label={label} className={`${stepClasses} no-underline hover:bg-plate`}>
        <span aria-hidden="true">{glyph}</span>
      </Link>
    );
  return (
    <nav aria-label={gameweekWords(gameweek)} className="flex min-h-tap shrink-0 items-stretch divide-x divide-plate-rule bg-stepper lg:min-h-subtab">
      {step(index > 0 ? gameweeks[index - 1] : undefined, previousLabel, previousGlyph)}
      <h2 className="flex grow items-center justify-center px-3 text-lead font-bold">
        <span aria-hidden="true">{gameweekShort(gameweek)}</span>
        <span className="sr-only">{gameweekWords(gameweek)}</span>
      </h2>
      {step(index !== -1 && index < gameweeks.length - 1 ? gameweeks[index + 1] : undefined, nextLabel, nextGlyph)}
    </nav>
  );
}

/** A team's name on its half's colour (S12.27), as a club's name sits on its own on the match
 *  page's scoreboard; plain on the plate with none. A team's name opens its team (S12.68), on its
 *  colour in the ink set here; the league's average, `teamId` null, is no team, so never a link. */
function NameOnColour({ colour, className = "", leagueId, teamId, children }: { colour: TeamColour | null; className?: string; leagueId: string; teamId: string | null; children: ReactNode }) {
  const paint = sidePaintOf(colour);
  return (
    <span
      data-team-colour={colour ?? undefined}
      className={`display-face ${className} ${paint === undefined ? "" : `px-2 ${TEXT_INKS[paint.ink]}`}`}
      style={paint === undefined ? undefined : { backgroundColor: paint.colour }}
    >
      {teamId === null ? (
        children
      ) : (
        <TeamLink leagueId={leagueId} teamId={teamId} className={paint === undefined ? undefined : "text-inherit"}>
          {children}
        </TeamLink>
      )}
    </span>
  );
}

/** A name in a game with no score is a block in its column, so its colour sits behind every line a
 *  long name wraps to, never its first alone, and it stays inside its half (S12.27, S12.14; #4755). */
const FIXTURE_NAME = "inline-block max-w-full wrap-break-word";

/** Two sides, before there is a score, each name on its colour as a scored game's are (S12.27). */
export function Fixture({ leagueId, team, opponent }: { leagueId: string; team: { teamId: string; teamName: string; colours: readonly TeamColour[] }; opponent: FixtureOpponent }) {
  const [teamColour, opponentColour] = matchupColours(team.colours, opponent.kind === "team" ? opponent.colours : undefined);
  return (
    <p className="grid grid-cols-sides items-baseline gap-3 px-3 py-2 text-lead font-bold sm:text-title">
      <span className="text-right">
        <NameOnColour colour={teamColour} className={FIXTURE_NAME} leagueId={leagueId} teamId={team.teamId}>
          {team.teamName}
        </NameOnColour>
      </span>
      <span className="text-muted">{versusWords}</span>
      <span>
        <NameOnColour colour={opponentColour} className={FIXTURE_NAME} leagueId={leagueId} teamId={teamIdOf(opponent)}>
          {sideName(opponent)}
        </NameOnColour>
      </span>
    </p>
  );
}

/** A side's team, for its name's link: none for the league's average. */
const teamIdOf = (side: MatchupSide | FixtureOpponent) => (side.kind === "team" ? side.teamId : null);

type TeamSide = Extract<MatchupSide, { kind: "team" }>;

/** How many of the men standing for a team have played, are on and are still to play. A starter
 *  whose matches are over with nobody to come on for him didn't play, his slot scoring nothing
 *  (S05.49), so he isn't counted (#4530). */
function standingOf(side: TeamSide) {
  const kinds = onPitch(side)
    .filter(({ autoSub }) => autoSub?.kind !== "unreplaced")
    .map(({ status }) => status.kind);
  const count = (kind: (typeof kinds)[number]) => kinds.filter((each) => each === kind).length;
  return { played: count("finished"), live: count("playing"), toPlay: count("yetToPlay") };
}

/** A team's standing in words, without who is on or still to play where the line by the score says it
 *  (S10.34), so each count shows once. */
function Standing({ side, saysLive, saysToPlay }: { side: TeamSide; saysLive: boolean; saysToPlay: boolean }) {
  const { played, live, toPlay } = standingOf(side);
  return (
    <span>
      {standingWords.played(played)}
      {saysLive && (
        <>
          {listSeparator}
          <span className="text-derived">{standingWords.live(live)}</span>
        </>
      )}
      {saysToPlay && `${listSeparator}${standingWords.toPlay(toPlay)}`}
    </span>
  );
}

/** What the manager needs, from his own side (S10.34): his margin and how many each side has still to
 *  play, or still on once nobody has (`countsOn`). Null once the matchup is final, and in one that isn't his. */
function needOf(sides: readonly [MatchupSide, MatchupSide], myTeamName: string | null): { words: string; countsOn: boolean } | null {
  if (myTeamName === null || !sides.some(({ provisional }) => provisional)) return null;
  const at = sides.findIndex((side) => side.kind === "team" && side.teamName === myTeamName);
  const mine = sides[at];
  if (mine?.kind !== "team") return null;
  const theirs = sides[1 - at]!;
  const men = { mine: standingOf(mine), theirs: theirs.kind === "team" ? standingOf(theirs) : null };
  return { words: needWords({ margin: inTenths(mine.points - theirs.points), ...men }), countsOn: countsMenOn(men.mine, men.theirs) };
}

/** What a side's roles and instructions earned, already in its score (S10.28): none in a classic
 *  league, which has neither, for the league's average, or before any of its men has played. */
function Tactics({ side, scoresRoles }: { side: MatchupSide; scoresRoles: boolean }) {
  const points = scoresRoles ? tacticsOf(side) : null;
  if (points === null) return null;
  return (
    <>
      {listSeparator}
      <span title={tacticsInScoreWords} className="whitespace-nowrap">
        {tacticsWords(points)}
      </span>
    </>
  );
}

/** Where each team's head stands over its pitch on the desk: in towards the score, the first clear
 *  of the stepper (the approved picture) and of the scoring notice under it, where one shows. */
const TOWARDS_SCORE = {
  first: "lg:items-end lg:pr-4 lg:pl-35 lg:group-has-data-notice:pl-46 lg:text-right",
  second: "lg:items-start lg:pl-4 lg:text-left",
} as const;

/** A team's name, on its half's colour (S12.27) as a club's name sits on its own on the match
 *  page's scoreboard, over one line saying who runs it, its standing and what its tactics made
 *  (Craig, 1 Jan 2027), and its override control, if any: in towards the score on
 *  the desk, centred in its half on a phone. */
type TeamHeadProps = { leagueId: string; side: MatchupSide; colour: TeamColour | null; control: ReactNode; stands: keyof typeof TOWARDS_SCORE; scoresRoles: boolean; saysLive: boolean; saysToPlay: boolean };
function TeamHead({ leagueId, side, colour, control, stands, scoresRoles, saysLive, saysToPlay }: TeamHeadProps) {
  return (
    <div className={`flex min-w-0 flex-col items-center gap-1 text-center lg:gap-0 ${TOWARDS_SCORE[stands]}`}>
      <NameOnColour colour={colour} className="text-lead wrap-break-word lg:text-title" leagueId={leagueId} teamId={teamIdOf(side)}>
        {sideName(side)}
      </NameOnColour>
      {side.kind === "team" && (
        <p className="text-soft">
          {side.managerName !== null && (
            <>
              <span className="wrap-break-word text-muted">{side.managerName}</span>
              {listSeparator}
            </>
          )}
          <Standing side={side} saysLive={saysLive} saysToPlay={saysToPlay} />
          <Tactics side={side} scoresRoles={scoresRoles} />
        </p>
      )}
      {control}
    </div>
  );
}

/** A side's colours: none for the league's average. */
const coloursOf = (side: MatchupSide) => (side.kind === "team" ? side.colours : undefined);

/** A total on its plate. */
const ScorePlate = ({ points }: { points: number }) => (
  <span className="bg-name-plate px-2 text-center text-title font-bold text-figure lg:min-w-16 lg:text-score">{figureWords(points)}</span>
);

/** The head of a scored matchup. `overrides` wraps the head's middle in the team override's
 *  controls, for whoever runs the league; null for anyone else. */
export function ScoredHead({
  leagueId,
  myTeamName,
  stepper,
  team,
  opponent,
  gameSwitch,
  overrides,
  pointsDelayed,
  scoresRoles,
}: {
  leagueId: string;
  /** The viewer's own team, null with none: whose side the line by the score takes (S10.34). */
  myTeamName: string | null;
  /** Whether the league plays roles and instructions, and so has a Tactics figure (gameMode.ts). */
  scoresRoles: boolean;
  stepper: ReactNode;
  team: MatchupSide;
  opponent: MatchupSide;
  gameSwitch: ReactNode;
  /** Whether the live points are held as last read: "Live points delayed" (spec/10 `S10.12`). */
  pointsDelayed: boolean;
  overrides: ((layout: (controlOf: (side: MatchupSide) => ReactNode) => ReactNode) => ReactNode) | null;
}) {
  const provisional = team.provisional || opponent.provisional;
  const [teamColour, opponentColour] = matchupColours(coloursOf(team), coloursOf(opponent));
  const need = needOf([team, opponent], myTeamName);
  const desk = useDesk();
  const middle = (controlOf: (side: MatchupSide) => ReactNode) => (
    <div className="grid grid-cols-sides items-start gap-x-2 px-2 py-2 lg:grid-cols-matchup lg:px-0">
      <TeamHead stands="first" leagueId={leagueId} side={team} colour={teamColour} control={controlOf(team)} scoresRoles={scoresRoles} saysLive={!need?.countsOn} saysToPlay={need === null} />
      <div className="flex flex-col items-center gap-1">
        <p className="flex gap-2">
          <span className="sr-only">{scoreWords(team.points, opponent.points)}</span>
          <span aria-hidden="true" className="flex gap-2 lg:gap-3">
            <ScorePlate points={team.points} />
            <ScorePlate points={opponent.points} />
          </span>
        </p>
        {/* One flex item, so the empty status adds no gap while the points keep up. */}
        <div className="flex flex-col items-center">
          <div className="flex items-baseline gap-3">
            <p aria-live="polite" className={provisional ? "text-soft" : "text-fact"}>
              {provisional ? <NotFinal className="text-inherit" /> : finalWords}
            </p>
            {desk && need !== null && <p>{need.words}</p>}
          </div>
          <Status words={pointsDelayed ? livePointsDelayedWords : null} className="alert-strip" />
        </div>
        {gameSwitch}
      </div>
      <TeamHead stands="second" leagueId={leagueId} side={opponent} colour={opponentColour} control={controlOf(opponent)} scoresRoles={scoresRoles} saysLive={!need?.countsOn} saysToPlay={need === null} />
      {/* On a phone the column between the names is too narrow for it, so it takes a row of its own. */}
      {!desk && need !== null && <p className="col-span-full pt-1 text-center">{need.words}</p>}
    </div>
  );
  return (
    // On a phone the stepper sits over the rest, as it does with no score; on the desk at the band's
    // left edge, the score in the middle of the page.
    <section aria-label={SCORE_LABEL} className="group relative bg-plate shadow-bevel-plate">
      <div className="lg:absolute lg:top-2 lg:left-0">{stepper}</div>
      {overrides === null ? middle(() => null) : overrides(middle)}
    </section>
  );
}
