import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import { LIST_FIGURES } from "../../convex/scouting/playersOrder";
import { shownPositions } from "../../convex/positions/positionTables";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";
import { playerCardPath } from "../playerCard/paths";
import { PositionChip } from "../ui/PositionChip";
import { TAKES_THE_TAP } from "../ui/ShortFor";
import { ShortlistStar } from "../ui/StarRating";
import { StatusChip } from "../ui/StatusChip";
import { NextMatches } from "../myTeam/SquadCells";
import { cellClassOf, ColumnHeads, SORTED, type ColumnWords } from "../ui/ColumnHeads";
import { ClubTag } from "../ui/ClubName";
import { statFigure } from "../shared/figures";
import { useMinute } from "../shared/useMinute";
import { PointsFigure } from "../ui/PointsFigure";
import { HeldBy } from "./HeldBy";
import type { BesideList, ListedPlayer, Period, PlayersSort, SortColumn } from "./seam";
import {
  columns,
  figureWords,
  noFigureWords,
  noPeriodPointsWords,
  noSeasonPointsWords,
  periodColumns,
  seasonColumns,
  selectPlayerLabel,
  shortlistedLabel,
  statLabel,
} from "./words";

/** The list's columns, as the approved picture draws them: "points" and the figures are over the
 *  list's period, "stat" is the shown stat's total over it, and "owner" the Status column, drawn
 *  in every view but Free agents, where it would say the same of each. */
type Column = "positions" | "name" | "nextMatches" | "owner" | "minutes" | "points" | "goals" | "assists" | "shotsOnTarget" | "stat";
const FIGURES = ["minutes", "points", "goals", "assists", "shotsOnTarget"] as const;
/** What the list's heads sort by: the club has no column of its own, as the picture sets it after
 *  the name. */
export type ListSortColumn = Exclude<SortColumn, "club">;
export type ListSort = PlayersSort & { by: ListSortColumn };
/** The columns a head press sorts by: each sorts by the column of its own name. */
const SORTABLE: readonly ListSortColumn[] = ["name", ...FIGURES, "stat"];
/** Columns a phone leaves out, for room. */
const DESK_ONLY: readonly Column[] = ["nextMatches", "owner", "goals", "assists", "shotsOnTarget"];

/** Columns of words, not figures. */
const WORDED: readonly Column[] = ["positions", "name", "nextMatches", "owner"];

/** Each column's width on the desk, as the approved picture sets them; what is left over goes after
 *  Next 3, or to Status where it is drawn. */
const DESK_WIDTHS: Partial<Record<Column, string>> = {
  positions: "lg:w-13 lg:pl-3",
  name: "lg:w-60",
  minutes: "lg:w-16",
  points: "lg:w-20",
  goals: "lg:w-13",
  assists: "lg:w-13",
  shotsOnTarget: "lg:w-14",
  stat: "lg:w-20",
};

/** A column's cells: names read from the left, figures line up on the right, and a phone leaves
 *  out what it has no room for. */
const cellClasses = (column: Column) => `${cellClassOf(WORDED.includes(column), DESK_ONLY.includes(column))} ${DESK_WIDTHS[column] ?? ""}`;

/** The players list itself: a head per column, sortable where it can be, and a row per player,
 *  which selects him. The points' head names the season they are from while they are last
 *  season's (`pointsSeason`); over the last few gameweeks, the figures' heads name the gameweeks on
 *  hover. A figure chosen as the shown stat is drawn in the stat's column alone, never twice. */
export function PlayersTable({
  leagueId,
  players,
  pointsSeason,
  period,
  periodGameweeks,
  stat,
  withStatus,
  beside,
  shortlisted,
  sort,
  sortBy,
  selected,
  select,
}: {
  leagueId: Id<"leagues">;
  players: readonly ListedPlayer[];
  pointsSeason: number | null;
  period: Period;
  /** The gameweeks the period counts (the list's). */
  periodGameweeks: readonly number[];
  stat: CatalogueStat | null;
  /** Whether the Status column is drawn: in every view but Free agents (S08.35 for Released). */
  withStatus: boolean;
  /** His club's next matches and his flag, which come apart from the list. */
  beside: BesideList;
  /** The codes on the manager's own shortlist, starred after the name. */
  shortlisted: ReadonlySet<number>;
  sort: ListSort;
  sortBy: (by: ListSortColumn) => void;
  selected: number | null;
  select: (player: ListedPlayer) => void;
}) {
  const figures = FIGURES.filter((figure) => figure === "points" || LIST_FIGURES[figure] !== stat?.stat);
  const shown: readonly Column[] = ["positions", "name", "nextMatches", ...(withStatus ? (["owner"] as const) : []), ...figures, ...(stat === null ? [] : (["stat"] as const))];
  const minute = useMinute();
  const noPointsWords = period !== "season" ? noPeriodPointsWords : noSeasonPointsWords(pointsSeason);
  // Too narrow a window for every column scrolls the list in its own panel, never the page (#3475).
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <ColumnHeads
          columns={{ ...columns, ...seasonColumns(pointsSeason), ...periodColumns(period, periodGameweeks), stat: statHead(stat) }}
          shown={shown}
          classOf={(column) => `${cellClasses(column)}${column === sort.by ? ` ${SORTED.head}` : ""}`}
          sort={{ ...sort, sortable: SORTABLE, sortBy }}
        />
        <tbody>
          {players.map((player) => (
            <tr
              key={player.playerId}
              aria-current={selected === player.playerId || undefined}
              {...TAKES_THE_TAP}
              onClick={() => select(player)}
              className="cursor-pointer border-t border-panel-rule aria-current:bg-row-lit aria-current:shadow-current-edge lg:h-row"
            >
              {shown.map((column) => (
                <PlayerCell key={column} column={column} sorted={column === sort.by} player={player} noPointsWords={noPointsWords} leagueId={leagueId} beside={beside} shortlisted={shortlisted.has(player.playerId)} minute={minute} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The stat column's head: the shown stat's short code, named by its catalogue name. With no stat
 *  shown the column isn't drawn, and its head is the filter's own word. */
const statHead = (stat: CatalogueStat | null): ColumnWords =>
  stat === null ? { short: statLabel, long: statLabel } : { short: stat.shortCode, long: stat.name };

/** One cell of a player's row: his name heads it and opens his card; his position chip is a button
 *  that selects him for the keyboard, as a press anywhere on the row does. */
function PlayerCell({
  column,
  sorted,
  player,
  noPointsWords,
  leagueId,
  beside,
  shortlisted,
  minute,
}: {
  column: Column;
  /** Whether the list is sorted by it, which lights it. */
  sorted: boolean;
  player: ListedPlayer;
  /** Why a player with no points has none, on the "—"'s hover. */
  noPointsWords: string;
  leagueId: Id<"leagues">;
  beside: BesideList;
  shortlisted: boolean;
  /** The screen's, which his Status is judged at. */
  minute: number;
}) {
  const className = `${cellClasses(column)}${sorted ? ` ${SORTED.cell}` : ""}`;
  switch (column) {
    case "positions": {
      const main = cardOpensAt(player.positions);
      return (
        <td className={className} title={shownPositions(player.positions)}>
          <button type="button" aria-label={selectPlayerLabel(player.name, main)} className="flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0">
            {main === null ? noFigureWords : <PositionChip label={main} />}
          </button>
        </td>
      );
    }
    case "name":
      return (
        <th scope="row" className={`${className} font-normal`}>
          <span className="flex items-center gap-2">
            <Link to={playerCardPath(leagueId, player.playerId)} onClick={(event) => event.stopPropagation()} className="inline-flex min-h-tap min-w-tap items-center font-semibold text-lead lg:min-h-0 lg:min-w-0">
              {player.name}
            </Link>
            <StatusChip flag={beside.flags.get(player.playerId)} className="size-3 shrink-0" />
            {shortlisted && <ShortlistStar label={shortlistedLabel} />}
            <ClubTag club={player.club} className="text-soft" />
          </span>
        </th>
      );
    case "nextMatches": {
      const matches = beside.nextFixtures?.get(player.club.clubId);
      return <td className={className}>{matches !== undefined && <div className="w-next-matches"><NextMatches matches={matches} /></div>}</td>;
    }
    case "owner":
      return (
        <td className={className}>
          <HeldBy player={player} minute={minute} />
        </td>
      );
    case "points":
      return <PointsFigure as="td" points={player.points} why={noPointsWords} className={className} />;
    case "stat":
      return <td className={`${className} font-bold text-figure`}>{player.stat === null ? noFigureWords : statFigure(player.stat)}</td>;
    default:
      return <td className={`${className} font-bold text-figure`}>{figureWords(player.figures[column])}</td>;
  }
}
