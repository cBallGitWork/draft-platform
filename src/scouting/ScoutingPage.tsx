import { useRef, useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { DEFAULT_PERIOD } from "../../convex/scouting/periods";
import { bidsClosedAt } from "../../convex/shared/runsAhead";
import { namedPlayers } from "./findPlayers";
import { Loading, PAGE_STACK, PageSection, PanelNote } from "../ui/Panel";
import { PlateTabs } from "../ui/PlateTabs";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useKeptView } from "../shared/keptView";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { useListSort, type SortAndStat } from "../shared/useListSort";
import { useMinute } from "../shared/useMinute";
import { usePages } from "../shared/usePages";
import { seasonLineWords } from "../shared/when/words";
import { Pager } from "../ui/Pager";
import { ComparePanel } from "./ComparePanel";
import { Filters } from "./Filters";
import type { ReplacingSearch } from "./paths";
import { PlayersTable, type ListSort, type ListSortColumn } from "./PlayersTable";
import { SelectedPlayer } from "./SelectedPlayer";
import { emptyWords, liveSelected } from "./listShown";
import type { BesideList, ListedPlayer, Period, PlayersFilters, ScoutingSeam } from "./seam";
import { OpenReport } from "./scouts/OpenReport";
import { ScoutsPanel, type TeamReport } from "./scouts/ScoutsPanel";
import { ShortlistPanel } from "./shortlist/ShortlistPanel";
import { StatRaceTab } from "./StatRaceTab";
import { countWords, loadingWords, PLAYERS_TITLE, releasedExplained, SCOUTING_TABS, SCOUTING_TITLE, scoutingTabsLabel, scoutingTabWords, type ScoutingTab } from "./words";

/** The list opens on free agents (the approved picture's README: "The list opens on free agents"), or
 *  on released players when there are none, as after a draft that puts the undrafted up for bids. */
const OPENING_FILTERS: PlayersFilters = { availability: "freeAgents", position: null, clubId: null };
/** The list opens on most points first. A head pressed first sorts names A to Z and figures most first. */
const OPENING_SORT: ListSort = { by: "points", descending: true };
const FIRST_DESCENDING: Record<ListSortColumn, boolean> = {
  name: false,
  points: true,
  stat: true,
  minutes: true,
  goals: true,
  assists: true,
  shotsOnTarget: true,
};

/** How many players the list shows at a time (the approved picture: "1 to 17 of 214"). */
const PLAYERS_PAGE = 17;

/** Where Compare is: closed, waiting for a second row, or open on two players, the second of them
 *  the manager's own (`yours`) from Compare with your [position]. */
type Compare = { kind: "none" } | { kind: "pickingSecond" } | { kind: "two"; codes: readonly [number, number]; yours: boolean };
const NO_COMPARE: Compare = { kind: "none" };

/** The Players tab's list as he left it for a player's card (keptView.tsx), with the player whose
 *  panel was open (`S19.11`). */
type KeptList = SortAndStat<ListSortColumn> & { filters: PlayersFilters; period: Period; name: string; page: number; selected: ListedPlayer | null };

/** Scouting (spec/19), for anyone in the league, under Players and Leaders tabs on its title
 *  plate (the approved picture): the players, or every team's season totals in the stat race. */
export function ScoutingPage({ league, seam, replacing: addressed = {} }: { league: LeagueSummary; seam: ScoutingSeam; replacing?: ReplacingSearch }) {
  // The address's Replace him or letter belongs to the league it was opened in: one switched from
  // here, or from a card he comes Back from, opens as new (#4629).
  const { elsewhere, keep } = useKeptView<null>("scoutingAddress", league.leagueId);
  keep(null);
  const replacing = elsewhere ? {} : addressed;
  const [tab, choose] = useState<ScoutingTab>("players");
  const beside = seam.useBesideList(league.leagueId, useMinute());
  // The scout's report opened from the Scouts panel, on either tab, read at the top of the Players
  // tab's right column.
  const [reading, setReading] = useState<TeamReport | null>(null);
  // The report a letter's link names (#4137): the Scouts panel opens it once the team's reports
  // load, then never again, however often the Players tab draws afresh.
  const [linkedReport, setLinkedReport] = useState(replacing.report);
  // A report Read on Leaders opens the Players tab scrolled to it on a phone; the tab chosen on its own isn't.
  const [readOnLeaders, markReadOnLeaders] = useState(false);
  const readFromLeaders = (report: TeamReport) => {
    setReading(report);
    markReadOnLeaders(true);
    choose("players");
  };
  const chooseTab = (chosen: ScoutingTab) => {
    markReadOnLeaders(false);
    choose(chosen);
  };
  const tabs = <PlateTabs label={scoutingTabsLabel} tabs={SCOUTING_TABS} words={scoutingTabWords} chosen={tab} choose={chooseTab} />;
  const season = beside.season && <span className="self-center text-soft">{seasonLineWords(beside.season.startYear, beside.season.latest ?? undefined)}</span>;
  return (
    <PageSection title={SCOUTING_TITLE} tabs={tabs} aside={season} className={PAGE_STACK}>
      {tab === "players" ? <PlayersTab league={league} seam={seam} replacing={replacing} beside={beside} reading={reading} revealAtOpen={readOnLeaders} read={setReading} linked={linkedReport} linkedOpened={() => setLinkedReport(undefined)} /> : <StatRaceTab league={league} seam={seam} read={readFromLeaders} />}
    </PageSection>
  );
}

/** The Players tab, as the approved picture lays it out: every Premier League player, filtered by
 *  who holds him, his position and his club, its figures and any stat shown over the season or the
 *  last 4 or 6 gameweeks, sorted by a column's head and found by name. Only a club, a stat or a
 *  period chosen reads the list again (#1552), and it is drawn a page at a time. A row selects him: his panel opens at
 *  the top of the right column, over the manager's shortlist and his team's scouts, whose reports
 *  open there too. Compare with another… then a second row puts the two side by side, until
 *  Clear or another row. */
function PlayersTab({
  league,
  seam,
  replacing,
  beside,
  reading,
  revealAtOpen,
  read,
  linked,
  linkedOpened,
}: {
  league: LeagueSummary;
  seam: ScoutingSeam;
  /** The manager's own man he came to replace, and the position the list opens on for it (`S08.45`). */
  replacing: ReplacingSearch;
  beside: BesideList;
  reading: TeamReport | null;
  /** Whether `reading` was opened on Leaders, so the tab opens scrolled to it on a phone. */
  revealAtOpen: boolean;
  /** Opens a scout's report in place of the selected player's panel, or closes it (null). */
  read: (report: TeamReport | null) => void;
  /** When the report a letter's link names was written, until it has opened (#4137). */
  linked: number | undefined;
  linkedOpened: () => void;
}) {
  // As he left it for a player's card, when he comes Back (#4462).
  const { kept: left, keep } = useKeptView<KeptList>("scouting", league.leagueId);
  const [opening] = useState<PlayersFilters>({ ...OPENING_FILTERS, position: replacing.position ?? null });
  const [filters, setFilters] = useState(left?.filters ?? opening);
  const { sort, sortBy, stat, show } = useListSort<ListSortColumn>(OPENING_SORT, FIRST_DESCENDING, left);
  const [name, find] = useState(left?.name ?? "");
  // While a changed club, stat or period loads, the last list stays up, so the club filter keeps its clubs.
  const [period, choosePeriod] = useState<Period>(left?.period ?? DEFAULT_PERIOD);
  // The player clicked, as his row read then; his panel draws him live (`shownSelected`).
  // Back from a card opens the panel he left open (`S19.11`).
  const [selected, setSelected] = useState<ListedPlayer | null>(left?.selected ?? null);
  // The player at the top of the right column, whom the list sends whatever its filters keep.
  const kept = reading?.playerId ?? selected?.playerId;
  const list = useLastLoaded(seam.usePlayersList(league.leagueId, filters, sort, stat?.stat ?? null, period, kept));
  // Once, when the first list lands and he hasn't filtered it himself.
  const [opened, setOpened] = useState(false);
  if (!opened && list !== undefined) {
    setOpened(true);
    if (filters === opening && list.players.length === 0) setFilters({ ...opening, availability: "onWaivers" });
  }
  const shortlist = seam.useShortlist(league.leagueId);
  const waivers = seam.useWaivers(league.leagueId);
  const minute = useMinute();
  // Nothing on who bids first while bids have closed and not settled (S08.39).
  const bidOrder = waivers === undefined || bidsClosedAt(waivers.runs[0] ?? null, minute) ? undefined : waivers.type;
  const shortlisted = new Set((shortlist ?? []).map(({ playerId }) => playerId));
  const [compare, setCompare] = useState(NO_COMPARE);
  const comparing = compare.kind === "pickingSecond";
  const comparison = seam.useComparison(league.leagueId, compare.kind === "two" ? compare.codes : null, stat?.stat ?? null, period);
  // On a phone what a tap opens tops the column under the list, so it is scrolled to once the list
  // above it is drawn; a report Read on Leaders, or the panel Back from a card opens, as the tab opens.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>({ ready: list !== undefined, atOpen: revealAtOpen || selected !== null });
  const compareTwo = (first: number, second: number, yours: boolean) => {
    setCompare({ kind: "two", codes: [first, second], yours });
    reveal();
  };
  const shownSelected = liveSelected(selected, list);
  seam.useKeepPer90(league.leagueId, stat?.stat ?? null, period, shownSelected !== null);
  const players = list === undefined ? undefined : namedPlayers(list.players, name);
  // Turned in the browser, over everyone the filters and the name box keep: a page asks nothing of the server.
  const pages = usePages(players ?? [], PLAYERS_PAGE, JSON.stringify([filters, sort, stat?.stat, period, name]), left?.page);
  // Till the list lands its page reads as the first, so the one he came Back to is kept meanwhile.
  keep({ filters, sort, stat, period, name, page: players === undefined ? (left?.page ?? 0) : pages.page, selected });
  const listTop = useRef<HTMLDivElement>(null);
  // On a phone a page is longer than the screen, so a turn starts at the top of the next.
  const backToTop = () => {
    if (listTop.current !== null && listTop.current.getBoundingClientRect().top < 0) listTop.current.scrollIntoView();
  };

  const reported = reading === null ? undefined : [...(list?.kept ? [list.kept] : []), ...(list?.players ?? [])].find(({ playerId }) => playerId === reading.playerId);

  const select = (player: ListedPlayer) => {
    read(null);
    if (comparing && selected !== null && player.playerId !== selected.playerId) {
      compareTwo(selected.playerId, player.playerId, false);
      return;
    }
    setSelected(player);
    setCompare(NO_COMPARE);
    reveal();
  };
  const openReport = (report: TeamReport) => {
    // One waiting for a second row to compare stops waiting: the report has taken its panel's place.
    if (comparing) setCompare(NO_COMPARE);
    read(report);
    reveal();
  };
  // A league that plays no roles shows no role fits (spec/22 `S22.8`).
  const showsStars = list?.mode.showsStars ?? true;
  const filterBy = (change: Partial<PlayersFilters>) => setFilters({ ...filters, ...change });
  return (
    <div className="grid items-start gap-2 lg:grid-cols-scouting">
      <section aria-label={PLAYERS_TITLE} className="min-w-0 bg-panel">
        <Filters
          filters={filters}
          classic={list?.mode.classic ?? false}
          clubs={list?.clubs}
          ownStats={list?.ownStats}
          scored={list?.scored}
          filterBy={filterBy}
          stat={stat}
          show={show}
          name={name}
          find={find}
          period={period}
          choosePeriod={choosePeriod}
        />
        {players === undefined ? (
          <Loading className="px-3 py-2">{loadingWords}</Loading>
        ) : players.length === 0 ? (
          <PanelNote>{emptyWords(filters, name)}</PanelNote>
        ) : (
          <div ref={listTop}>
            <PlayersTable
              leagueId={league.leagueId}
              players={pages.rows}
              beside={beside}
              pointsSeason={list?.pointsSeason ?? null}
              period={period}
              periodGameweeks={list?.periodGameweeks ?? []}
              stat={stat}
              withStatus={filters.availability !== "freeAgents"}
              shortlisted={shortlisted}
              sort={sort}
              sortBy={sortBy}
              selected={reading?.playerId ?? shownSelected?.playerId ?? null}
              select={select}
            />
            <Pager pages={pages} turned={backToTop} />
            {/* The pager says how many there are, but only while there is a page to turn. */}
            {pages.before === 0 && pages.after === 0 && <PanelNote>{countWords(players.length)}</PanelNote>}
          </div>
        )}
        {/* Under the list, where it costs the players no row (S08.35; Craig, 1 Jan 2027). */}
        {filters.availability === "onWaivers" && <PanelNote>{releasedExplained(bidOrder)}</PanelNote>}
      </section>
      <div ref={column} className="flex min-w-0 flex-col gap-2">
        {/* Compare takes his panel's place at the top of the column (the approved picture); closing it brings the panel back. */}
        {reading !== null && (
          <OpenReport key={`${reading.playerId}-${reading.writtenAt}`} leagueId={league.leagueId} showsStars={showsStars} report={reading} player={reported ?? null} shortlisted={shortlisted.has(reading.playerId)} seam={seam} close={() => read(null)} />
        )}
        {reading === null && shownSelected !== null && compare.kind !== "two" && (
          <SelectedPlayer
            key={shownSelected.playerId}
            showsStars={showsStars}
            leagueId={league.leagueId}
            player={shownSelected}
            pointsSeason={list?.pointsSeason ?? null}
            period={period}
            stat={stat}
            shortlisted={shortlisted.has(shownSelected.playerId)}
            comparing={comparing}
            dropping={replacing.replacing}
            seam={seam}
            compare={() => setCompare(comparing ? NO_COMPARE : { kind: "pickingSecond" })}
            compareWith={(yours) => compareTwo(shownSelected.playerId, yours, true)}
            close={() => {
              setSelected(null);
              setCompare(NO_COMPARE);
            }}
          />
        )}
        {reading === null && compare.kind === "two" && (
          <ComparePanel
            key={compare.codes.join()}
            showsStars={showsStars}
            leagueId={league.leagueId}
            comparison={comparison}
            pointsSeason={list?.pointsSeason ?? null}
            period={period}
            stat={stat}
            yours={compare.yours}
            ownTeamName={league.teamName}
            seam={seam}
            clear={() => setCompare(NO_COMPARE)}
          />
        )}
        <ShortlistPanel leagueId={league.leagueId} ownTeamName={league.teamName} seam={seam} />
        <ScoutsPanel leagueId={league.leagueId} seam={seam} read={openReport} linked={linked} linkedOpened={linkedOpened} />
      </div>
    </div>
  );
}
