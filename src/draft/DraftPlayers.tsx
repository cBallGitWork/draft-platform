import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import type { LeaguePosition } from "../../convex/positions/positionTables";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";
import { BesideLabel } from "../ui/BesideLabel";
import { ClubShort } from "../ui/ClubName";
import { StatBox } from "../ui/StatBox";
import { StatusChip } from "../ui/StatusChip";
import { statFigure } from "../shared/figures";
import type { HisFlag } from "../shared/words";
import type { ListedPlayer, PlayersFilters, PlayersSort } from "../scouting/seam";
import { columns, figureWords, noFigureWords, noneMatchWords, statLabel } from "../scouting/words";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useKeptView } from "../shared/keptView";
import { useListSort, type SortAndStat } from "../shared/useListSort";
import { cellClassOf, ColumnHeads, type ColumnWords } from "../ui/ColumnHeads";
import { Loading, Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import {
  FIRST_DESCENDING,
  keptPlayers,
  OPENING_SORT,
  OVERVIEW_COLUMNS,
  sortedPlayers,
  withFigures,
  type RoomPlayer,
  type RoomSortColumn,
} from "./playersView";
import { PositionTabs } from "./PositionTabs";
import type { DraftSeam, GreyedPlayer, RoomFigures } from "./seam";
import { stillToDraft, type StillNeeds } from "./stillToDraft";
import {
  draftColumns,
  findLabel,
  findPlaceholder,
  lastSeasonPointsColumn,
  leavesShortWords,
  listedCountWords,
  pointsInSeasonColumn,
  loadingPlayersWords,
  notLegalWords,
  overviewWords,
  PLAYERS_TITLE,
  queueMarkWords,
  selectLabel,
  statsLabel,
  takenWords,
} from "./words";

// The draft room's players list (spec/04, The draft room; #1099), as its approved picture draws it:
// Scouting's players (spec/19) nobody has drafted (Craig, 4 Nov 2026, on #1099: "rec yes"), a
// position tab and Find in the title bar, and the overview's stats, with Scouting's stat box for
// the others ("a easy to see view first, and section to allow user to deepdive"). It opens on the
// site's ranking. A player the reader's team can't take stays in his place, greyed out, with why
// (Craig, 4 Nov 2026); one in the reader's queue says where. A row opens his panel beside the list
// (PickPanel.tsx).

/** The list asks Scouting for every player, by name, and keeps those nobody has drafted, free
 *  agents or, once the draft is over, on waivers (#4512); the tab, Find and the column heads work
 *  on them here, as the figures they sort by are the draft room's own. */
const EVERYONE: PlayersFilters = { availability: "all", position: null, clubId: null };
const BY_NAME: PlayersSort = { by: "name", descending: false };

type Column = "positions" | RoomSortColumn;
/** The desk's column widths, as the picture sets them, leaving the rest to the names. */
const DESK_WIDTHS: Record<Column, string> = {
  positions: "lg:w-15",
  name: "",
  rank: "lg:w-16",
  seasonPoints: "lg:w-19",
  lastSeasonPoints: "lg:w-19",
  appearances: "lg:w-13",
  goals: "lg:w-13",
  assists: "lg:w-13",
  cleanSheets: "lg:w-13",
  stat: "lg:w-19",
};
const cellClasses = (column: Column) => `${cellClassOf(column === "positions" || column === "name")} ${DESK_WIDTHS[column]}`;

/** On the desk, under the pinned title bar (S04.47; pinnedHead.ts), the list's own bar, kept to its
 *  36px by `level`, then its column heads under it; for those to stick to the window, the table's
 *  box scrolls sideways only on a phone. */
const PINNED_BAR_AND_HEADS =
  "lg:[&>div:first-child]:sticky lg:[&>div:first-child]:top-(--pinned-head) lg:[&>div:first-child]:z-10 lg:[&_thead]:sticky lg:[&_thead]:top-[calc(var(--pinned-head)+var(--spacing-subtab))] lg:[&_thead]:z-2";

const FIND_ID = "draft-players-find";
const STATS_ID = "draft-players-stats";

/** The list's tab, Find, sort and stat as he left them for a player's card (keptView.tsx). */
type KeptList = SortAndStat<RoomSortColumn> & { position: LeaguePosition | null; find: string };

/** Why each greyed-out player can't be taken, by his id. */
export type WhyNot = ReadonlyMap<number, GreyedPlayer["reason"]>;

export function DraftPlayers({
  leagueId,
  usePlayersList,
  figures,
  flags,
  started,
  whyNot,
  needs,
  queue,
  selected,
  select,
  picksMade,
}: {
  leagueId: Id<"leagues">;
  usePlayersList: DraftSeam["usePlayersList"];
  figures: RoomFigures | undefined;
  /** Every man out or doubtful, by his id. */
  flags: ReadonlyMap<number, HisFlag>;
  /** Whether the draft has started, so the count is of those left. */
  started: boolean;
  whyNot: WhyNot;
  /** What the reader's squad must still draft. */
  needs: StillNeeds;
  /** The reader's queue, by id, first choice first. */
  queue: readonly number[];
  selected: ListedPlayer | null;
  select: (player: RoomPlayer) => void;
  /** How many picks the room has made; each one empties Find, leaving the tab, sort and stat (#4526). */
  picksMade: number;
}) {
  // As he left it for a player's card, when he comes Back (#4462).
  const { kept: left, keep } = useKeptView<KeptList>("draftPlayers", leagueId);
  const [position, setPosition] = useState<LeaguePosition | null>(left?.position ?? null);
  const [find, setFind] = useState(left?.find ?? "");
  const [picksSeen, setPicksSeen] = useState(picksMade);
  if (picksSeen !== picksMade) {
    setPicksSeen(picksMade);
    setFind("");
  }
  const { sort, sortBy, stat, show } = useListSort<RoomSortColumn>(OPENING_SORT, FIRST_DESCENDING, left);
  keep({ position, find, sort, stat });
  // While a changed stat loads, the last list stays up.
  const list = useLastLoaded(usePlayersList(leagueId, EVERYONE, BY_NAME, stat?.stat ?? null));
  // Mid-season, last season's points, then this season's (Scouting's), beside its overview (S04.58).
  const thisSeason = list?.pointsSeason === null ? (figures?.thisSeason ?? null) : null;
  const points: readonly Column[] = thisSeason === null ? ["lastSeasonPoints"] : ["lastSeasonPoints", "seasonPoints"];
  const shown: readonly Column[] = ["positions", "name", "rank", ...points, ...(stat === null ? OVERVIEW_COLUMNS : (["stat"] as const))];
  const sortable = shown.filter((column): column is RoomSortColumn => column !== "positions");
  const queuePlace = new Map(queue.map((code, index) => [code, index + 1]));
  const listed = list && figures && withFigures(list.players.filter(undrafted), figures.players);
  const players = listed && sortedPlayers(keptPlayers(listed, position, find), sort);
  const titleBar = (
    <span className="flex min-w-0 grow flex-wrap items-center gap-x-3 lg:flex-nowrap">
      <PositionTabs classic={list?.mode.classic ?? false} chosen={position} choose={setPosition} />
      <BesideLabel id={FIND_ID} label={findLabel} className="lg:shrink-0">
        <input id={FIND_ID} type="search" value={find} placeholder={findPlaceholder} onChange={(event) => setFind(event.target.value)} className="text-box w-full lg:min-h-bar-control lg:w-40" />
      </BesideLabel>
      <span className="ml-auto flex shrink-0 items-center gap-3 whitespace-nowrap">
        {listed && <span className="text-soft">{listedCountWords(listed.length, started)}</span>}
        <StatBox id={STATS_ID} label={statsLabel} noneWords={overviewWords} ownStats={list?.ownStats} scored={list?.scored} stat={stat} show={show} look="button" />
      </span>
    </span>
  );
  return (
    <Panel title={PLAYERS_TITLE} titleShown={false} aside={titleBar} level className={`min-w-0 grow basis-squad-table ${PINNED_BAR_AND_HEADS}`}>
      {players === undefined ? (
        <Loading className="px-3 py-2">{loadingPlayersWords}</Loading>
      ) : players.length === 0 ? (
        <PanelNote>{noneMatchWords}</PanelNote>
      ) : (
        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full border-collapse">
            <ColumnHeads<Column, RoomSortColumn>
              columns={headsOf(stat, figures?.lastSeason ?? null, thisSeason)}
              shown={shown}
              classOf={cellClasses}
              sort={{ ...sort, sortable, sortBy }}
            />
            <tbody>
              {players.map((player) => (
                <PlayerRow
                  key={player.playerId}
                  player={player}
                  flag={flags.get(player.playerId)}
                  shown={shown}
                  whyNot={whyNot.get(player.playerId)}
                  needs={needs}
                  queuePlace={queuePlace.get(player.playerId)}
                  current={selected?.playerId === player.playerId}
                  select={select}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/** The columns' heads: Scouting's Pos and Player, the draft room's figures, each season's points
 *  named by its season (this season's only shown mid-season), and the stat column's head, the
 *  shown stat's short code, named by its catalogue name. */
const headsOf = (stat: CatalogueStat | null, lastSeason: number | null, thisSeason: number | null): Record<Column, ColumnWords> => ({
  positions: columns.positions,
  name: columns.name,
  ...draftColumns,
  seasonPoints: thisSeason === null ? columns.seasonPoints : pointsInSeasonColumn(thisSeason),
  lastSeasonPoints: lastSeasonPointsColumn(lastSeason),
  stat: stat === null ? { short: statLabel, long: statLabel } : { short: stat.shortCode, long: stat.name },
});

/** Whether nobody has drafted the player and he has a position, so the list keeps him (S04.34). */
const undrafted = ({ ownerTeamName, positioned }: ListedPlayer) => ownerTeamName === null && positioned;

/** Why a team can't take a player: the team that has him first, else the squad rule it would break. */
export const whyNotOf = (player: ListedPlayer, whyNot: GreyedPlayer["reason"] | undefined): { on: string } | GreyedPlayer["reason"] | null =>
  player.ownerTeamName !== null ? { on: player.ownerTeamName } : (whyNot ?? null);

/** whyNotOf in the reader's words, naming what his squad still `needs` for a man who would leave it
 *  short (S04.86); null when his team can take the player. */
export const whyNotWords = (player: ListedPlayer, whyNot: GreyedPlayer["reason"] | undefined, needs: StillNeeds): string | null => {
  const why = whyNotOf(player, whyNot);
  if (why === null) return null;
  if (typeof why === "object") return takenWords(why.on);
  return why === "areasShort" ? leavesShortWords(stillToDraft(needs, player.positions)) : notLegalWords[why];
};

/** A figure's cell words: the figure, or "—" where there is none. */
const figureCell = (figure: number | null) => (figure === null ? noFigureWords : figureWords(figure));

/** A player's row: greyed out, chip and all, with why, when the reader's team can't take him; after
 *  his club, his mark when he is out or doubtful, then his place in the reader's queue. */
function PlayerRow({
  player,
  flag,
  shown,
  whyNot,
  needs,
  queuePlace,
  current,
  select,
}: {
  player: RoomPlayer;
  flag: HisFlag | undefined;
  shown: readonly Column[];
  whyNot: GreyedPlayer["reason"] | undefined;
  needs: StillNeeds;
  queuePlace: number | undefined;
  current: boolean;
  select: (player: RoomPlayer) => void;
}) {
  const note = whyNotWords(player, whyNot, needs);
  const greyed = note !== null;
  return (
    <tr aria-current={current || undefined} className={`border-t border-panel-rule aria-current:bg-name-plate aria-current:shadow-current-edge lg:h-row ${greyed ? "text-muted" : ""}`}>
      {shown.map((column) => {
        const className = cellClasses(column);
        switch (column) {
          case "positions": {
            const main = cardOpensAt(player.positions);
            return <td key={column} className={className}>{main !== null && <PositionChip label={main} dimmed={greyed} />}</td>;
          }
          case "name":
            return (
              <th key={column} scope="row" className={`${className} font-normal whitespace-nowrap`}>
                <button
                  type="button"
                  aria-label={selectLabel(player.name)}
                  aria-pressed={current}
                  onClick={() => select(player)}
                  className={`inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0 ${greyed ? "" : "text-lead"}`}
                >
                  {player.name}
                </button>
                <ClubShort club={player.club} className="ml-1 text-muted" />
                <StatusChip flag={flag} className="ml-1.5 size-3 align-middle" />
                {note !== null ? (
                  <span className="ml-2 whitespace-normal text-muted">{note}</span>
                ) : (
                  queuePlace !== undefined && <span className="ml-2 text-soft">{queueMarkWords(queuePlace)}</span>
                )}
              </th>
            );
          case "seasonPoints":
          case "lastSeasonPoints": {
            const points = column === "seasonPoints" ? player.seasonPoints : player.figure.lastSeasonPoints;
            return (
              <td key={column} className={`${className} ${greyed || points === null ? "text-muted" : "font-bold text-figure"}`}>
                {figureCell(points)}
              </td>
            );
          }
          case "rank":
            return (
              <td key={column} className={className}>
                {figureCell(player.figure.rank)}
              </td>
            );
          case "stat":
            return (
              <td key={column} className={className}>
                {player.stat === null ? noFigureWords : statFigure(player.stat)}
              </td>
            );
          default:
            return (
              <td key={column} className={className}>
                {figureCell(player.figure.overview[column])}
              </td>
            );
        }
      })}
    </tr>
  );
}
