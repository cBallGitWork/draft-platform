import { useState, type ReactNode, type RefObject } from "react";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { Link, useNavigate } from "@tanstack/react-router";
import { footballLink, matchPath } from "./paths";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { ColumnHeads } from "../ui/ColumnHeads";
import { Loading, Notice, PAGE_STACK, PageSection, Panel, PanelNote, PlatelessNote } from "../ui/Panel";
import { PageNotice } from "../ui/pageNotice";
import { Vidiprinter } from "../matchup/Vidiprinter";
import { OwnerName } from "../ui/OwnerName";
import { NotFinal } from "../ui/match/NotFinal";
import { useMinute } from "../shared/useMinute";
import { PositionChip } from "../ui/PositionChip";
import { MatchMarks } from "../ui/match/MatchMarks";
import type { MatchMan, MatchPageData, CompetitionSeam } from "./seam";
import { ClubPlateWords, isUnused, MatchPlayerStats, PointsCell, StatViewSwitch, ViewSwitch } from "./MatchPlayerStats";
import { anyPlaced, MatchPitch, offPitch } from "./MatchPitch";
import { MatchManPanel } from "./MatchManPanel";
import { TeamStats } from "./MatchTeamStats";
import { CompetitionTabs } from "./CompetitionTabs";
import { TALL_PLATE } from "./tallPlate";
import { AbandonedMark } from "./AbandonedMark";
import { Scoreboard } from "./Scoreboard";
import {
  backLabel,
  backWords,
  cameOnWords,
  wentOffWords,
  COMMENTARY_TITLE,
  highlightsNotHeldLabel,
  LINEUP_VIEWS,
  lineupViewLabel,
  lineupViewWords,
  type LineupView,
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
  noFigureWords,
  noLinesWords,
  noMatchWords,
  noMenWords,
  offPitchColumns,
  pointsProblemWords,
  previousGlyph,
  provisionalWords,
  provWords,
  sheetLabel,
  SUBSTITUTES_TITLE,
  unusedLabel,
} from "./words";

/** One real Premier League match (spec/10, The match page), live: the score and clock, each club's
 *  team sheet with every man's points and the team they're for, "Free agent" or "Released", the five team
 *  stats, and the match's commentary, newest first. Opened from the Premier League's fixtures (spec/18) and from a
 *  player's status on the matchup. `picked`, from the address, is the man whose panel is open (S10.9). */
export function MatchPage({ league, seam, fixtureCode, picked, isAdmin }: { league: LeagueSummary; seam: CompetitionSeam; fixtureCode: number; picked?: number; isAdmin: boolean }) {
  const match = seam.useMatch(league.leagueId, useMinute(), fixtureCode);
  const navigate = useNavigate();
  // Into the address, replacing it, so Back from his card and a reload keep him; his name again, or
  // the panel's X, clears him (Craig, 19 Nov 2026, on #2607: "Yes, name again or an X closes it").
  // The page stays where it is, and on a phone, where his panel tops the column under the lineups,
  // opening it scrolls there.
  const show = (player: number | undefined) => void navigate({ to: matchPath(fixtureCode), search: { player }, replace: true, resetScroll: false });
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();
  const pick = (playerCode: number) => {
    if (playerCode !== picked) reveal();
    show(playerCode === picked ? undefined : playerCode);
  };
  const picking: Picking = { leagueId: league.leagueId, picked, pick, close: () => show(undefined), column };
  return (
    <PageSection title={MATCH_TITLE} plate={false} className={PAGE_STACK}>
      {match === undefined ? (
        <PlatelessNote>
          <Loading>{loadingMatchWords}</Loading>
        </PlatelessNote>
      ) : match === null ? (
        <PlatelessNote>
          <p className="text-muted">{noMatchWords}</p>
        </PlatelessNote>
      ) : (
        <HeldMatch match={match} picking={picking} mark={isAdmin ? <AbandonedMark seam={seam} fixtureCode={fixtureCode} abandoned={match.abandoned} /> : null} />
      )}
    </PageSection>
  );
}

/** The man whose panel is open on Overview (S10.9): his name opens it, or closes it when his panel
 *  is the one open, and `close` is the panel's X. */
type Picking = { leagueId: string; picked: number | undefined; pick(playerCode: number): void; close(): void; column: RefObject<HTMLDivElement | null> };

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
      <CompetitionTabs label={matchTabsLabel} tabs={MATCH_TABS} words={matchTabWords} chosen={tab} choose={choose} greyed={{ highlights: highlightsNotHeldLabel }}>
        {tab === "playerStats" && <StatViewSwitch view={view} choose={chooseView} />}
        {tab === "overview" && pitchHeld && (
          <ViewSwitch label={lineupViewLabel} name="match-lineup-view" views={LINEUP_VIEWS} words={lineupViewWords} view={lineupView} choose={chooseLineupView} />
        )}
      </CompetitionTabs>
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
      <div ref={picking.column} className="grid items-start gap-2 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
        {pickedMan !== undefined && (
          <MatchManPanel man={pickedMan} clubCode={pickedMan.side === null ? null : { home, away }[pickedMan.side].code} leagueId={picking.leagueId} prov={prov} close={picking.close} />
        )}
        <TeamStats home={home} away={away} stats={teamStats} />
        <Vidiprinter commentary={commentary} title={COMMENTARY_TITLE} noLinesWords={noLinesWords} minutes clubs={[home, away]} className={TALL_PLATE} />
      </div>
      {moved.length > 0 && <TeamSheet club={null} men={moved} aside={prov} picking={picking} />}
    </div>
  );
}

/** Back to Football's fixtures in the match's gameweek, and where the match is (the approved
 *  picture's Back row): "◄ Back  Premier League, GW11". */
function BackRow({ gameweek }: { gameweek: number | null }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link {...footballLink(gameweek)} aria-label={backLabel(gameweek)} className="secondary-action gap-1 lg:min-h-8 lg:px-3 lg:text-data">
        <span aria-hidden="true">{previousGlyph}</span>
        {backWords}
      </Link>
      <span className="text-soft">{matchWhereWords(gameweek)}</span>
      <PageNotice className="ml-auto" />
    </div>
  );
}

/** The sheets' points are live until the gameweek's are final (spec/10 S10.10). */
function ProvTag() {
  return (
    <NotFinal fallback={provisionalWords} className="font-normal text-muted">
      {provWords}
    </NotFinal>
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
