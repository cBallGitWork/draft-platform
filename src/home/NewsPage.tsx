import { useId, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { MAIL_PATH } from "../frame/menu";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { OPENED_BY_ITS_BUTTON, OPENED_BY_ITS_BUTTON_CLASSES, OPENS_ROW } from "../ui/PickRow";
import { Loading, Panel, PANEL_LIST_ROW, PanelNote } from "../ui/Panel";
import { useMinute } from "../shared/useMinute";
import { KindChip } from "../ui/KindChip";
import { HomeSection } from "./HomeSection";
import { NewsPlayer } from "./NewsPlayer";
import type { HomeSeam, LeagueNews, NewsAsked, NewsMove, NewsPlayer as Player } from "./seam";
import {
  dateWords,
  everyKindWords,
  everyTeamWords,
  fromTeamWords,
  gotWords,
  kindFilterLabel,
  leftToWords,
  LETTER_TITLE,
  letGoWords,
  lostLabelWords,
  lostNoteWords,
  moveDayWords,
  newestFirstWords,
  newsColumns,
  newsKindWords,
  newsLoadingWords,
  newsTableLabel,
  NEWS_TITLE,
  noNewsWords,
  olderMovesWords,
  stillOnTeamWords,
  swapWords,
  teamFilterLabel,
  tradedNames,
  tradeTeamsAndWords,
  whenWords,
} from "./words";

type TradedPicks = Extract<NewsMove, { kind: "tradeMade" }>["gets"]["picks"];
type Filter = Pick<NewsAsked, "teamId" | "kind">;
type Column = keyof typeof newsColumns;
const COLUMNS: readonly Column[] = ["when", "kind", "team", "joined", "left", "note"];
const CELL = cellClassOf(true);
/** Columns a phone leaves out, for room: the detail says what they would. */
const DESK_ONLY: readonly Column[] = ["when", "note"];
/** A trade's one line runs its two teams over the Team, In and Out columns. */
const TRADE_COLUMNS = ["team", "joined", "left"] as const satisfies readonly Column[];
const cellClasses = (column: Column) => cellClassOf(true, DESK_ONLY.includes(column));
/** The Kind filter's options, in the words' order. */
const KINDS = Object.keys(newsKindWords) as NewsMove["kind"][];
/** A row's place: what it was filed as, which no other move shares. */
const keyOf = (move: NewsMove) => `${move.filed}`;

/** What the moves on screen share: the league, the filter, the selected move, and how many older
 *  pages are open. */
type Shared = {
  leagueId: Id<"leagues">;
  seam: HomeSeam;
  filter: Filter;
  selected: string | null;
  select: (move: NewsMove) => void;
  opened: number;
  open: (pages: number) => void;
};

/** League home's News tab (#1356; docs/design/approved/home/, The News tab): every team's completed
 *  moves, newest first, with Team and Kind filters, Older moves paging back, the commissioner's
 *  latest letter pinned on top, and the selected move's detail on the right. */
export function NewsPage({ league, seam }: { league: LeagueSummary; seam: HomeSeam }) {
  const [filter, setFilter] = useState<Filter>({ teamId: null, kind: null });
  const [opened, open] = useState(0);
  const [chosen, choose] = useState<NewsMove | null>(null);
  const gameweek = seam.useGameweek(league.leagueId, useMinute());
  const first = seam.useLeagueNews(league.leagueId, { before: null, ...filter });
  const filterBy = (next: Filter) => {
    setFilter(next);
    open(0);
    choose(null);
  };
  const selected = chosen ?? first?.moves[0] ?? null;
  return (
    <HomeSection league={league} gameweek={gameweek}>
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-news">
        <Panel title={NEWS_TITLE} aside={<span className="text-soft">{newestFirstWords}</span>}>
          {first === undefined ? (
            <Loading className="px-3 py-2">{newsLoadingWords}</Loading>
          ) : (
            <>
              <PinnedLetter letter={first.pinnedLetter} />
              <Filters teams={first.teams} filter={filter} filterBy={filterBy} />
              {first.moves.length === 0 && first.older === null ? (
                <PanelNote>{noNewsWords}</PanelNote>
              ) : (
                <div className="overflow-x-auto">
                  <table aria-label={newsTableLabel} className="w-full border-collapse">
                    <ColumnHeads columns={newsColumns} shown={COLUMNS} classOf={cellClasses} />
                    <tbody>
                      <PageRows
                        page={first}
                        depth={0}
                        shared={{ leagueId: league.leagueId, seam, filter, selected: selected && keyOf(selected), select: choose, opened, open }}
                      />
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </Panel>
        {selected !== null && <Detail move={selected} leagueId={league.leagueId} />}
      </div>
    </HomeSection>
  );
}

/** The commissioner's latest letter, pinned on top: it opens Mail. */
function PinnedLetter({ letter }: { letter: LeagueNews["pinnedLetter"] }) {
  if (letter === null) return null;
  return (
    <Link to={MAIL_PATH} className="flex min-h-tap flex-wrap items-center gap-3 border-b border-panel-rule bg-row-lit px-3 shadow-event-edge hover:bg-stepper lg:min-h-9">
      <span>
        <KindChip>{LETTER_TITLE}</KindChip>
      </span>
      <span className="grow font-bold">{letter.subject}</span>
      <span className="text-soft">{dateWords(letter.at)}</span>
    </Link>
  );
}

function Filters({ teams, filter, filterBy }: { teams: LeagueNews["teams"]; filter: Filter; filterBy: (filter: Filter) => void }) {
  const teamId = useId();
  const kindId = useId();
  return (
    <div className="flex flex-wrap items-center gap-3 px-3 py-2">
      <label htmlFor={teamId}>{teamFilterLabel}</label>
      <select
        id={teamId}
        value={filter.teamId ?? ""}
        onChange={(event) => filterBy({ ...filter, teamId: event.target.value === "" ? null : (event.target.value as Id<"teams">) })}
        className="text-box"
      >
        <option value="">{everyTeamWords}</option>
        {teams.map((team) => (
          <option key={team.teamId} value={team.teamId}>
            {team.teamName}
          </option>
        ))}
      </select>
      <label htmlFor={kindId}>{kindFilterLabel}</label>
      <select
        id={kindId}
        value={filter.kind ?? ""}
        onChange={(event) => filterBy({ ...filter, kind: KINDS.find((kind) => kind === event.target.value) ?? null })}
        className="text-box"
      >
        <option value="">{everyKindWords}</option>
        {KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {newsKindWords[kind]}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A page's rows, then the next older page once opened, or Older moves while there is one. */
function PageRows({ page, depth, shared }: { page: LeagueNews; depth: number; shared: Shared }) {
  return (
    <>
      {page.moves.map((move) => (
        <MoveRow key={keyOf(move)} move={move} shared={shared} />
      ))}
      {page.older !== null &&
        (depth < shared.opened ? (
          <OlderPage before={page.older} depth={depth + 1} shared={shared} />
        ) : (
          <tr>
            <td colSpan={COLUMNS.length} className="px-3">
              <button type="button" onClick={() => shared.open(depth + 1)} className="min-h-tap lg:min-h-9">
                {olderMovesWords}
              </button>
            </td>
          </tr>
        ))}
    </>
  );
}

function OlderPage({ before, depth, shared }: { before: NonNullable<LeagueNews["older"]>; depth: number; shared: Shared }) {
  const page = shared.seam.useLeagueNews(shared.leagueId, { before, ...shared.filter });
  if (page === undefined) {
    return (
      <tr>
        <td colSpan={COLUMNS.length}>
          <Loading className="px-3 py-1">{newsLoadingWords}</Loading>
        </td>
      </tr>
    );
  }
  return <PageRows page={page} depth={depth} shared={shared} />;
}

/** One move on one line; a press anywhere on it opens its detail. */
function MoveRow({ move, shared }: { move: NewsMove; shared: Shared }) {
  const current = shared.selected === keyOf(move);
  const open = (words: ReactNode) => (
    <button type="button" aria-pressed={current} onClick={() => shared.select(move)} className={`${OPENS_ROW} min-h-tap min-w-tap text-left align-middle font-semibold lg:min-h-row`}>
      {words}
    </button>
  );
  return (
    <tr
      {...OPENED_BY_ITS_BUTTON}
      aria-current={current || undefined}
      className={`${OPENED_BY_ITS_BUTTON_CLASSES} h-row border-t border-panel-rule hover:bg-stepper aria-current:bg-row-picked aria-current:shadow-current-edge`}
    >
      <td className={`${cellClasses("when")} whitespace-nowrap text-soft`}>{whenWords(move.at)}</td>
      <td className={`${CELL} sm:whitespace-nowrap`}>
        <KindChip>{newsKindWords[move.kind]}</KindChip>
      </td>
      {move.kind === "tradeMade" ? (
        <>
          <th scope="row" colSpan={TRADE_COLUMNS.length} className={CELL}>
            {open(
              <>
                {move.teamName} <span className="font-normal">{tradeTeamsAndWords}</span> {move.otherTeamName}
              </>,
            )}
          </th>
          <td className={`${cellClasses("note")} text-soft`}>{swapWords(move)}</td>
        </>
      ) : (
        <>
          <th scope="row" className={CELL}>
            {open(move.teamName)}
          </th>
          <td className={CELL}>{move.joined !== null && <NewsPlayer player={move.joined} />}</td>
          <td className={CELL}>{move.left !== null && <NewsPlayer player={move.left} />}</td>
          <td className={`${cellClasses("note")} text-soft`}>
            {move.kind === "playerLostFromData" ? stillOnTeamWords : move.fromTeamName !== null && fromTeamWords(move.fromTeamName)}
          </td>
        </>
      )}
    </tr>
  );
}

/** The selected move: who joined the team, who left it and where he went, and who made it; for a
 *  trade, what each side got. */
function Detail({ move, leagueId }: { move: NewsMove; leagueId: Id<"leagues"> }) {
  const frame = { title: newsKindWords[move.kind], aside: <span className="text-soft">{moveDayWords(move)}</span> };
  if (move.kind === "tradeMade") {
    return (
      <Panel {...frame}>
        <DetailSide label={gotWords(move.teamName)} leagueId={leagueId} {...move.gets} />
        <DetailSide label={gotWords(move.otherTeamName)} leagueId={leagueId} {...move.gives} />
      </Panel>
    );
  }
  const { joined, left, teamName, fromTeamName, toWaivers, gone } = move;
  if (move.kind === "playerLostFromData") {
    return <Panel {...frame}>{left !== null && <DetailSide label={lostLabelWords(teamName)} leagueId={leagueId} players={[left]} note={lostNoteWords} />}</Panel>;
  }
  return (
    <Panel {...frame}>
      {joined !== null && <DetailSide label={gotWords(teamName)} leagueId={leagueId} players={[joined]} note={fromTeamName === null ? undefined : fromTeamWords(fromTeamName)} />}
      {left !== null && <DetailSide label={letGoWords(teamName)} leagueId={leagueId} players={[left]} note={toWaivers === null ? undefined : leftToWords(toWaivers, gone)} />}
    </Panel>
  );
}

/** One side of the detail: its label, then each player, and any pick, on a line of its own. */
function DetailSide({ label, leagueId, players, picks = [], note }: { label: string; leagueId: Id<"leagues">; players: readonly Player[]; picks?: TradedPicks; note?: string }) {
  return (
    <div className={PANEL_LIST_ROW}>
      <span className="text-soft">{label}</span>
      {players.map((player) => (
        <span key={player.playerCode} className="flex min-h-row flex-wrap items-center gap-x-3">
          <NewsPlayer player={player} cardIn={leagueId} /> {note !== undefined && <span className="text-soft">{note}</span>}
        </span>
      ))}
      {tradedNames({ players: [], picks }).map((pick) => (
        <span key={pick} className="flex min-h-row items-center font-semibold">
          {pick}
        </span>
      ))}
    </div>
  );
}
