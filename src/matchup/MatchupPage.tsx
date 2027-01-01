import { useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { MatchupSide } from "../../convex/matchup/matchupShape";
import { BYE } from "../../convex/table/teamGames";
import { runs } from "../leagues/access";
import { PlayerBreakdown } from "./PlayerBreakdown";
import { TeamOverrides } from "../ui/TeamOverride";
import { Loading, PAGE_STACK, PageSection, PanelNote, PlatelessNote } from "../ui/Panel";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { useDesk, useRevealOnPhone } from "../shared/useRevealOnPhone";
import { Fixture, GameSwitch, ScoredHead, Stepper, type HeadToHead } from "./MatchupHead";
import { SidePanel } from "./SidePanel";
import { Vidiprinter } from "./Vidiprinter";
import { CENTRE_VIEWS, feedEmpty, openingView, StatsView, type CentreView } from "./StatsView";
import { PlateTabs } from "../ui/PlateTabs";
import { useTermHover } from "../ui/GuideTerm";
import { TERM_ENTRIES } from "../guide/paths";
import type { MatchupAsked, MatchupSeam } from "./seam";
import {
  byeWords,
  centreViewsLabel,
  centreViewWords,
  loadingWords,
  MATCHUP_TITLE,
  noCommentaryWords,
  noGamesWords,
  noGameWords,
  notBegunWords,
  noTeamWords,
  sideName,
  totalPointsWords,
  unscoredWords,
  VIDIPRINTER_TITLE,
} from "./words";

type Scored = Extract<HeadToHead["game"], { kind: "scored" }>;

/** The matchup (spec/10, The matchup, as a live match; spec/12): one head-to-head in one gameweek,
 *  laid out as its approved picture: the head with the totals, then each side's pitch flanking a
 *  centre column, which holds the vidiprinter or the Stats view (S10.14) and, once a man is tapped,
 *  his breakdown at its top.
 *  Live until every match is final. A manager lands on My team (spec/12); this is a tab away, and
 *  any fixture links here. */
export function MatchupPage({ league, seam, asked }: { league: LeagueSummary; seam: MatchupSeam; asked: MatchupAsked }) {
  // No query takes the minute: the matchup is worked out at it (liveMatchup.ts). When a deadline
  // passes, the gameweek it opens on moves and the matchup is read again, so the last one is held
  // meanwhile rather than blanking; another matchup asked for loads afresh.
  const matchup = useLastLoaded(seam.useMatchup(league.leagueId, useMinute(), asked), `${asked.teamId}/${asked.gameweek}/${asked.game}`);
  return (
    // No title plate: the approved picture's score band sits straight under the top bar.
    <PageSection title={MATCHUP_TITLE} plate={false} className={PAGE_STACK}>
      {matchup === undefined ? (
        <PlatelessNote>
          <Loading>{loadingWords}</Loading>
        </PlatelessNote>
      ) : matchup.kind === "totalPoints" ? (
        <PlatelessNote>
          <p className="text-muted">{totalPointsWords}</p>
        </PlatelessNote>
      ) : matchup.kind === "noTeam" ? (
        <PlatelessNote>
          <p className="text-muted">{noTeamWords}</p>
        </PlatelessNote>
      ) : (
        <HeadToHeadMatchup league={league} seam={seam} matchup={matchup} />
      )}
    </PageSection>
  );
}

function HeadToHeadMatchup({ league, seam, matchup }: { league: LeagueSummary; seam: MatchupSeam; matchup: HeadToHead }) {
  const { teamName, gameweek, deadline, game } = matchup;
  if (gameweek === null) {
    return (
      <PlatelessNote>
        <p className="text-muted">{noGamesWords(teamName)}</p>
      </PlatelessNote>
    );
  }
  const gameSwitch = <GameSwitch matchup={matchup} gameweek={gameweek} />;
  const stepper = <Stepper matchup={matchup} gameweek={gameweek} />;
  if (game.kind === "scored") {
    // Whoever runs the league overrides a team's total under its name (spec/14 S14.6; #903). Keyed
    // by the gameweek, so a deadline passing shuts a form opened on the one before.
    const overrides = runs(league)
      ? (layout: (controlOf: (side: MatchupSide) => ReactNode) => ReactNode) => (
          <TeamOverrides
            key={gameweek}
            leagueId={league.leagueId}
            gameweek={gameweek}
            seam={seam}
            layout={(controlOf) => layout((side) => controlOf(side.kind === "team" ? side : null))}
          />
        )
      : null;
    return <ScoredMatchup leagueId={league.leagueId} myTeamName={league.teamName} shownKey={`${matchup.teamId}/${gameweek}/${matchup.gameNumber}`} mode={matchup.mode} game={game} stepper={stepper} gameSwitch={gameSwitch} overrides={overrides} />;
  }
  return (
    <>
      {/* On the desk the keys sit together at the top left, the size and place a scored head
          gives them (ScoredHead), rather than stretching across the page (#4528). */}
      <div className="lg:mt-2 lg:self-start">{stepper}</div>
      <div className="bg-panel">
        {game.kind === "none" ? (
          <PanelNote>{noGameWords(teamName, gameweek)}</PanelNote>
        ) : game.kind === BYE ? (
          <>
            {gameSwitch}
            <PanelNote>{byeWords(teamName)}</PanelNote>
          </>
        ) : (
          <>
            <Fixture leagueId={league.leagueId} team={matchup} opponent={game.opponent} />
            {gameSwitch}
            <PanelNote>{game.kind === "notBegun" ? notBegunWords(deadline) : unscoredWords(game.reason)}</PanelNote>
          </>
        )}
      </div>
    </>
  );
}

/** The clubs of both sides' men's matches, each once: every one the feed's lines write (S12.113). One
 *  the football sync doesn't hold has no name to give. */
function clubsPlaying(sides: readonly MatchupSide[]) {
  const matches = sides.flatMap((side) => (side.kind === "team" ? [...side.lineup.starters, ...side.lineup.bench].flatMap(({ breakdown }) => breakdown) : []));
  const names = new Map(matches.flatMap(({ home, homeName, away, awayName }) => [[home, homeName] as const, [away, awayName] as const]));
  return [...names].flatMap(([shortName, name]) => (shortName === null || name === null ? [] : [{ shortName, name }]));
}

/** The man whose breakdown is open and his side's name, found afresh in each side as the live
 *  matchup moves; none once neither side holds him (another gameweek's matchup, say). */
function pickedMan(sides: readonly MatchupSide[], picked: number | null) {
  for (const side of sides) {
    if (side.kind !== "team") continue;
    const found = [...side.lineup.starters, ...side.lineup.bench].find((slot) => slot.playerCode === picked);
    if (found !== undefined) return { slot: found, teamName: sideName(side) };
  }
  return undefined;
}

/** The view the centre column opens on, until the manager picks one (S10.15, S10.33). The feed's first
 *  line brings the feed up on the desk, where the column keeps its size; on a phone, where the
 *  pitch under it would jump, a matchup that opened on Stats for want of a line stays there. */
function useOpeningView(shownKey: string, sides: readonly MatchupSide[], commentary: Scored["commentary"]): CentreView {
  const desk = useDesk();
  const empty = feedEmpty(commentary);
  const [opened, setOpened] = useState({ shownKey, empty });
  if (opened.shownKey !== shownKey) setOpened({ shownKey, empty });
  return !desk && opened.empty ? "stats" : openingView(sides, commentary);
}

/** `myTeamName` is the viewer's own team, null with none; `shownKey` says which matchup this is. */
function ScoredMatchup({
  leagueId,
  myTeamName,
  shownKey,
  mode,
  game: { team, opponent, commentary, version, pointsDelayed, stats },
  stepper,
  gameSwitch,
  overrides,
}: {
  leagueId: string;
  myTeamName: string | null;
  shownKey: string;
  mode: HeadToHead["mode"];
  game: Scored;
  stepper: ReactNode;
  gameSwitch: ReactNode;
  overrides: Parameters<typeof ScoredHead>[0]["overrides"];
}) {
  const [picked, setPicked] = useState<number | null>(null);
  // Tapping the man whose breakdown is open closes it.
  // On a phone his breakdown tops the column between the pitches, so opening it scrolls there.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();
  const pick = (playerCode: number) => {
    if (playerCode !== picked) reveal();
    setPicked(playerCode === picked ? null : playerCode);
  };
  const picking = { picked, pick };
  const open = pickedMan([team, opponent], picked);
  const [view, setView] = useState<CentreView | null>(null);
  const opening = useOpeningView(shownKey, [team, opponent], commentary);
  const shown = view ?? opening;
  // A tab is a button, so the Live feed's Guide entry is its hover alone (#3196).
  const feedHover = useTermHover(TERM_ENTRIES.liveFeed);
  const tabs = (
    // Closer to the plate's edge than its title would be, the tabs having room of their own.
    <span className="-ml-3 flex self-stretch">
      <PlateTabs label={centreViewsLabel} tabs={CENTRE_VIEWS} words={centreViewWords} chosen={shown} choose={setView} hovers={{ vidiprinter: feedHover }} alone />
    </span>
  );
  return (
    <>
      <ScoredHead leagueId={leagueId} myTeamName={myTeamName} stepper={stepper} team={team} opponent={opponent} gameSwitch={gameSwitch} overrides={overrides} pointsDelayed={pointsDelayed} scoresRoles={mode.scoresRoles} />
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-matchup">
        <SidePanel leagueId={leagueId} side={team} classic={mode.classic} picking={picking} />
        {/* On the desk it runs to the foot of the pitches beside it, whatever it holds, its lines
            scrolling within it (the approved picture). */}
        <div className="relative min-w-0">
          <div ref={column} className="flex flex-col gap-2 lg:absolute lg:inset-0 lg:overflow-y-auto">
            {open !== undefined && <PlayerBreakdown leagueId={leagueId} slot={open.slot} teamName={open.teamName} version={version} close={() => setPicked(null)} />}
            {shown === "stats" ? (
              <StatsView leagueId={leagueId} sides={[team, opponent]} stats={stats} scoresRoles={mode.scoresRoles} picking={picking} heading={tabs} />
            ) : (
              <Vidiprinter
                commentary={commentary}
                title={VIDIPRINTER_TITLE}
                heading={tabs}
                noLinesWords={noCommentaryWords}
                clubs={clubsPlaying([team, opponent])}
                // A column for each team, the league's average having none (readCommentary.ts).
                teams={{
                  names: [team, opponent].flatMap((side) => (side.kind === "team" ? [side.teamName] : [])),
                  marked: open === undefined ? null : { playerCode: open.slot.playerCode, name: open.slot.name },
                }}
              />
            )}
          </div>
        </div>
        <SidePanel leagueId={leagueId} side={opponent} classic={mode.classic} picking={picking} />
      </div>
    </>
  );
}
