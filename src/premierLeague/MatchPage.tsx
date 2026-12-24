import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { footballLink, matchPath } from "./paths";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { inkOn } from "../../convex/football/clubColours";
import { useClubColours } from "../shared/clubColours";
import { ClubMark } from "../ui/ClubName";
import { ClubLink } from "./ClubLink";
import { ColumnHeads } from "../ui/ColumnHeads";
import { Loading, Notice, PAGE_STACK, PageSection, Panel, PanelNote, Status, TEXT_INKS } from "../ui/Panel";
import { hasKickedOff, PlayedState } from "../shared/match/PlayedState";
import { Vidiprinter } from "../matchup/Vidiprinter";
import { OwnerName } from "../ui/OwnerName";
import { GuideTerm } from "../ui/GuideTerm";
import { TERM_ENTRIES } from "../guide/paths";
import { useMinute } from "../shared/useMinute";
import { PositionChip } from "../ui/PositionChip";
import type { MatchMan, MatchPageData, PremierLeagueSeam } from "./seam";
import { MatchMarks } from "./MatchMarks";
import { ClubPlateWords, isUnused, MatchPlayerStats, PointsCell, StatViewSwitch, ViewSwitch } from "./MatchPlayerStats";
import { anyPlaced, MatchPitch, offPitch } from "./MatchPitch";
import { MatchManPanel } from "./MatchManPanel";
import { TeamStats } from "./MatchTeamStats";
import { PageTabs } from "./PageTabs";
import { TALL_PLATE } from "./tallPlate";
import { AbandonedMark } from "./AbandonedMark";
import {
  backLabel,
  backWords,
  cameOnWords,
  wentOffWords,
  COMMENTARY_TITLE,
  goalsWords,
  highlightsNotHeldLabel,
  LINEUP_VIEWS,
  lineupViewLabel,
  lineupViewWords,
  type LineupView,
  kickoffDayWords,
  livePointsDelayedWords,
  loadingMatchWords,
  MATCH_TITLE,
  MATCH_TABS,
  matchColumns,
  type MatchTab,
  type StatView,
  matchTabsLabel,
  matchTabWords,
  matchWhereWords,
  MOVED_TITLE,
  noDateWords,
  noFigureWords,
  noLinesWords,
  noMatchWords,
  noMenWords,
  offPitchColumns,
  pointsProblemWords,
  previousGlyph,
  provisionalWords,
  provWords,
  SCORE_LABEL,
  ruledAssistLine,
  ruledAssistsLabel,
  scorersLabel,
  scorersWords,
  sheetLabel,
  SUBSTITUTES_TITLE,
  unusedLabel,
  versusWords,
} from "./words";

/** One real Premier League match (spec/10, The match page), live: the score and clock, each club's
 *  team sheet with every man's points and the team they're for, "Free agent" or "Released", the five team
 *  stats, and the match's commentary, newest first. Opened from the Premier League's fixtures (spec/18) and from a
 *  player's status on the matchup. `picked`, from the address, is the man whose panel is open (S10.9). */
export function MatchPage({ league, seam, fixtureCode, picked, isAdmin }: { league: LeagueSummary; seam: PremierLeagueSeam; fixtureCode: number; picked?: number; isAdmin: boolean }) {
  const match = seam.useMatch(league.leagueId, useMinute(), fixtureCode);
  const navigate = useNavigate();
  // Into the address, replacing it, so Back from his card and a reload keep him; his name again, or
  // the panel's X, clears him (Craig, 19 Nov 2026, on #2607: "Yes, name again or an X closes it").
  const show = (player: number | undefined) => void navigate({ to: matchPath(fixtureCode), search: { player }, replace: true });
  const picking: Picking = { leagueId: league.leagueId, picked, pick: (playerCode) => show(playerCode === picked ? undefined : playerCode), close: () => show(undefined) };
  return (
    <PageSection title={MATCH_TITLE} plate={false} className={PAGE_STACK}>
      {match === undefined ? (
        <Loading>{loadingMatchWords}</Loading>
      ) : match === null ? (
        <p className="text-muted">{noMatchWords}</p>
      ) : (
        <HeldMatch match={match} picking={picking} mark={isAdmin ? <AbandonedMark seam={seam} fixtureCode={fixtureCode} abandoned={match.abandoned} /> : null} />
      )}
    </PageSection>
  );
}

/** The man whose panel is open on Overview (S10.9): his name opens it, or closes it when his panel
 *  is the one open, and `close` is the panel's X. */
type Picking = { leagueId: string; picked: number | undefined; pick(playerCode: number): void; close(): void };

/** `mark` is the admin's abandoned mark, at the scoreboard's foot; null for anyone else. */
function HeldMatch({ match, picking, mark }: { match: MatchPageData; picking: Picking; mark: ReactNode }) {
  const { pointsProblem, gameweek, provisional } = match;
  const [tab, choose] = useState<MatchTab>("overview");
  const [view, chooseView] = useState<StatView>("stats");
  const [lineupView, chooseLineupView] = useState<LineupView>("list");
  const prov = provisional ? <ProvTag /> : undefined;
  // No pitch until a sheet has placed the men (S10.13): no switch, and the list.
  const pitchHeld = anyPlaced(match.men);
  return (
    <>
      <BackRow gameweek={gameweek} />
      <Scoreboard match={match}>{mark}</Scoreboard>
      {/* Overview | Player stats | Highlights under the scoreboard (S10.8, S10.11); Highlights greyed until it is built. */}
      <PageTabs label={matchTabsLabel} tabs={MATCH_TABS} words={matchTabWords} chosen={tab} choose={choose} greyed={{ highlights: highlightsNotHeldLabel }}>
        {tab === "playerStats" && <StatViewSwitch view={view} choose={chooseView} />}
        {tab === "overview" && pitchHeld && (
          <ViewSwitch label={lineupViewLabel} name="match-lineup-view" views={LINEUP_VIEWS} words={lineupViewWords} view={lineupView} choose={chooseLineupView} />
        )}
      </PageTabs>
      {pointsProblem !== null && <Notice>{pointsProblemWords(pointsProblem)}</Notice>}
      {tab === "playerStats" ? <MatchPlayerStats match={match} aside={prov} view={view} /> : <Overview match={match} prov={prov} view={pitchHeld ? lineupView : "list"} picking={picking} />}
    </>
  );
}

/** The lineups beside the team stats and the commentary: two team sheets with List; with Pitch, both
 *  elevens on one pitch as they stand now, each side's substitutes and men who went off on its sheet
 *  beside it (S10.9). The picked man's panel tops the right column. */
function Overview({ match: { home, away, men, teamStats, commentary }, prov, view, picking }: { match: MatchPageData; prov: ReactNode; view: LineupView; picking: Picking }) {
  const pickedMan = men.find((man) => man.playerCode === picking.picked);
  const moved = men.filter((man) => man.side === null);
  const sideMen = { home: men.filter((man) => man.side === "home"), away: men.filter((man) => man.side === "away") };
  const sheets = ([home, away] as const).map((club, index) => {
    const his = index === 0 ? sideMen.home : sideMen.away;
    return <TeamSheet key={club.code} club={club} men={view === "pitch" ? offPitch(his) : his} beside={view === "pitch"} aside={prov} picking={picking} />;
  });
  return (
    <div className={`grid items-start gap-2 lg:grid-cols-2 ${view === "pitch" ? "xl:grid-cols-match-pitch" : "xl:grid-cols-match-list"}`}>
      {view === "pitch" ? (
        <>
          <div className="grid items-start gap-2">{sheets}</div>
          <MatchPitch home={home} away={away} men={men} picked={picking.picked} pick={picking.pick} />
        </>
      ) : (
        sheets
      )}
      {/* Side by side under the lineups on the desk, stacked in the third column on a wide one. */}
      <div className="grid items-start gap-2 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
        {pickedMan !== undefined && (
          <MatchManPanel man={pickedMan} clubCode={pickedMan.side === null ? null : { home, away }[pickedMan.side].code} leagueId={picking.leagueId} prov={prov} close={picking.close} />
        )}
        <TeamStats home={home} away={away} stats={teamStats} />
        <Vidiprinter commentary={commentary} title={COMMENTARY_TITLE} noLinesWords={noLinesWords} minutes className={TALL_PLATE} />
      </div>
      {moved.length > 0 && <TeamSheet club={null} men={moved} aside={prov} picking={picking} />}
    </div>
  );
}

/** Back to Football's fixtures in the match's gameweek, and where the match is (the approved
 *  picture's Back row): "◄ Back  Premier League, GW11". */
function BackRow({ gameweek }: { gameweek: number | null }) {
  return (
    <p className="flex items-center gap-3">
      <Link {...footballLink(gameweek)} aria-label={backLabel(gameweek)} className="secondary-action gap-1 lg:min-h-8 lg:px-3 lg:text-data">
        <span aria-hidden="true">{previousGlyph}</span>
        {backWords}
      </Link>
      <span className="text-soft">{matchWhereWords(gameweek)}</span>
    </p>
  );
}

/** The sheets' points are live until the gameweek's are final (spec/10 S10.10). */
function ProvTag() {
  return (
    <GuideTerm entry={TERM_ENTRIES.notFinal} fallback={provisionalWords} className="font-normal text-muted">
      {provWords}
    </GuideTerm>
  );
}

/** The clubs' halves of the scoreboard, each in its first colour, with the score, or "v" before
 *  kickoff, and the clock on the plate between them; under it each side's scorers and when it kicks
 *  off (the approved picture). */
function Scoreboard({ match: { home, away, score, kickoff, pointsDelayed, scorers }, children }: { match: MatchPageData; children: ReactNode }) {
  const goals = goalsWords(score);
  return (
    <section aria-label={SCORE_LABEL}>
      <div className="grid min-h-18 grid-cols-sides items-stretch">
        <ScoreboardSide club={home} className="flex-row-reverse" />
        <div className="flex flex-col items-center justify-center bg-plate px-4 shadow-bevel-plate sm:w-44">
          {goals === null ? <p className="text-title font-bold text-soft">{versusWords}</p> : <p className="whitespace-nowrap text-title font-bold text-figure sm:text-score sm:leading-10">{goals}</p>}
          <p aria-live="polite">{hasKickedOff(score) && <PlayedState score={score} long />}</p>
        </div>
        <ScoreboardSide club={away} className="" />
      </div>
      <div className="grid grid-cols-sides items-baseline gap-3 px-3 py-1 text-soft">
        <Scorers club={home} goals={scorers.home} className="text-left" />
        <p className="text-center">{kickoff === null ? noDateWords : kickoffDayWords(kickoff)}</p>
        <Scorers club={away} goals={scorers.away} className="text-right" />
      </div>
      <Status words={pointsDelayed ? livePointsDelayedWords : null} className="alert-strip" />
      {children}
    </section>
  );
}

/** A side's scorers under its half (S10.7; the approved picture: home's left, away's right); an
 *  empty cell before its first goal, keeping the kickoff in the middle. Under them, how the assist
 *  stands of each goal sent with no assister (spec/24 S24.18). */
function Scorers({ club, goals, className }: { club: Club; goals: MatchPageData["scorers"]["home"]; className: string }) {
  const ruled = goals.flatMap(({ minute, assist }) => (assist === undefined ? [] : [{ minute, assist }]));
  return (
    <div>
      <p aria-label={scorersLabel(club.name)} className={className}>
        {scorersWords(goals)}
      </p>
      {ruled.length > 0 && (
        <ul aria-label={ruledAssistsLabel(club.name)} className={`${className} text-muted`}>
          {ruled.map(({ minute, assist }, index) => (
            <li key={index}>{ruledAssistLine(minute, assist)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One half of the scoreboard: the club's mark, beside the score, and its name on its first colour
 *  (spec/10, The match page; spec/12, Club colours), inked in whichever of the two inks reads on it. */
function ScoreboardSide({ club, className }: { club: Club; className: string }) {
  const { primary } = useClubColours()(club.code);
  return (
    <div data-club-side={club.shortName} className={`display-face flex items-center justify-start gap-2 px-3 text-title sm:px-5 ${TEXT_INKS[inkOn(primary)]} ${className}`} style={{ backgroundColor: primary }}>
      <ClubMark code={club.code} size="heading" />
      <ClubLink club={club} className="text-inherit" />
    </div>
  );
}

type Club = MatchPageData["home"];

const isLeft = (column: keyof typeof matchColumns) => column !== "points";
/** A sheet's cells: the position and the points as narrow as they are, the names and owners the rest. */
const SHEET_CELLS: Record<keyof typeof matchColumns, string> = { position: "w-0 pl-3 pr-2", player: "px-2", owner: "px-2", points: "w-0 px-3" };

/** A club's men as the sheet named them: the starters, then a Substitutes plate and the bench; or
 *  `beside` the pitch, the men off it alone. `club` is null for the men no longer at either. */
function TeamSheet({ club, men, beside = false, aside, picking }: { club: Club | null; men: MatchMan[]; beside?: boolean; aside: ReactNode; picking: Picking }) {
  const title = club?.name ?? MOVED_TITLE;
  const starters = beside ? men : men.filter((man) => man.started);
  const substitutes = beside ? [] : men.filter((man) => !man.started);
  return (
    <Panel title={<ClubPlateWords club={club} />} aside={aside} className={TALL_PLATE}>
      {men.length === 0 ? (
        <PanelNote>{noMenWords}</PanelNote>
      ) : (
        <table aria-label={sheetLabel(title)} className="w-full border-collapse">
          <ColumnHeads columns={beside ? offPitchColumns : matchColumns} classOf={(column) => `py-0.5 ${SHEET_CELLS[column]} ${isLeft(column) ? "text-left" : "text-right"}`} />
          <tbody>
            {starters.map((man) => (
              <ManRow key={man.playerCode} man={man} picking={picking} />
            ))}
            {substitutes.length > 0 && (
              <tr>
                <th colSpan={Object.keys(matchColumns).length} scope="colgroup" className="bg-plate px-3 py-0.5 text-left font-semibold shadow-bevel-plate">
                  {SUBSTITUTES_TITLE}
                </th>
              </tr>
            )}
            {substitutes.map((man) => (
              <ManRow key={man.playerCode} man={man} picking={picking} />
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** One man: an unused substitute greyed, his points a dash as he never came on, one who came on
 *  marked, his goals, assists and cards marked after his name (S10.9), the team his points are for under Owner (S10.7), or for a man
 *  no lineup held at the deadline "Free agent", or "Released" while he is up for bids (S10.22), the viewer's own men lit, and his points, greyed while his team's lineup doesn't count
 *  them, as the matchup greys a bench man (spec/14). A free agent's show plainly: "people don't
 *  think grey means no teams" (Craig, 31 Oct 2026). His name opens his panel, and the picked man's
 *  row has the cyan bar (S10.9). */
function ManRow({ man, picking }: { man: MatchMan; picking: Picking }) {
  const { playerCode, name, position, started, played, sub, ownerTeamName, onWaivers, mine, marks } = man;
  const unused = isUnused(man);
  const isPicked = picking.picked === playerCode;
  return (
    <tr
      aria-current={isPicked || undefined}
      className={`border-t border-panel-rule aria-current:shadow-current-edge lg:h-row ${unused ? "text-muted" : ""} ${mine ? "bg-row-lit" : ""}`}
    >
      <td className={SHEET_CELLS.position}>{position === null ? noFigureWords : <PositionChip label={position} />}</td>
      <th scope="row" className={`${SHEET_CELLS.player} text-left text-lead font-semibold`}>
        <button type="button" aria-expanded={isPicked} onClick={() => picking.pick(playerCode)} className="min-h-tap min-w-tap text-left font-semibold lg:min-h-0 lg:min-w-0">
          {name}
        </button>
        <MatchMarks marks={marks} />
        {!started && played === true && <SubMinute words={cameOnWords(sub.cameOn?.minute ?? null)} />}
        {sub.wentOff !== null && <SubMinute words={wentOffWords(sub.wentOff.minute)} />}
        {unused && <span className="sr-only"> {unusedLabel}</span>}
      </th>
      <td className={`${SHEET_CELLS.owner} text-left ${mine ? "font-semibold text-fact" : ownerTeamName === null ? "" : "text-soft"}`}>
        <OwnerName teamName={ownerTeamName} onWaivers={onWaivers} />
      </td>
      <PointsCell man={man} />
    </tr>
  );
}

/** When a man came on or went off, after his name. */
function SubMinute({ words }: { words: string }) {
  return <span className="ml-2 text-data font-semibold whitespace-nowrap text-event">{words}</span>;
}
