import type { ReactNode } from "react";
import { KEEPER_POSITION } from "../../../convex/lineup/pitch";
import type { SeasonStats } from "../../../convex/squads/teamSquad";
import { ClubTag } from "../../ui/ClubName";
import { TAKES_THE_TAP } from "../../ui/ShortFor";
import { cellClassOf, ColumnHeads, PINNED, ROW_TINT } from "../../ui/ColumnHeads";
import { Placeholder } from "../../ui/Placeholder";
import { PointsFigure } from "../../ui/PointsFigure";
import { PositionChipRow } from "../../ui/PositionChip";
import { hasChips, seasonPointsHead, unheldPlayerWords } from "../../shared/words";
import type { TeamSquad } from "../seam";
import { StatusChip } from "../../ui/StatusChip";
import { GoneWords, NextMatches, NotPlayingTag } from "../SquadCells";
import { startsGroup } from "./squadOrder";
import { PositionMarks, type PositionMark } from "../tactics/positionMarks";
import { benchWords, figureWords, lastGameweekLong, noPointsWords, noStatsWords, openPanelLabel, squadColumns, squadTableLabel } from "./words";

export type Row = TeamSquad["players"][number];
type Column = keyof typeof squadColumns;
type Stat = keyof SeasonStats;

/** The Stats view's columns, left to right (the approved picture): Next 3 at the far right. */
const STATS: readonly Stat[] = ["appearances", "minutes", "goals", "assists", "cleanSheets", "saves", "yellowCards", "redCards"];
const COLUMNS: readonly Column[] = ["number", "positions", "player", "season", "last", ...STATS, "next"];
/** Words on the left; every other column on the right, Next 3 too, as the picture has it. */
const WORDS: readonly Column[] = ["positions", "player"];

/** The squad's cells, a head and the cells under it: a 28px row on the desk (plate.md, Decided). */
export const squadCellClass = (words: boolean) => `${cellClassOf(words)} py-1 lg:py-0.5`;
export const SQUAD_ROW = "border-t border-panel-rule lg:h-row";
const GROUP_START = "border-t-2 border-row-picked lg:h-row";
const cellClasses = (column: Column) => squadCellClass(WORDS.includes(column));
/** The player's name's head, pinned at the left in either view while the figures slide under it
 *  on a phone (#4762). */
export const pinnedNameHead = (column: string) => (column === "player" ? ` ${PINNED.head} left-0` : "");

/** The Stats view (the approved picture): each player's season in one row, the bench's names
 *  muted, and a tap on a row opens his season panel. `rows` are in the table's order (squadOrder). */
export function SquadTable({
  teamName,
  rows,
  unheld,
  scoresRoles,
  lastGameweek,
  starting,
  marks,
  selected,
  onSelect,
}: {
  teamName: string;
  rows: readonly Row[];
  unheld: readonly number[];
  /** Whether the league plays roles (gameMode.ts), whose points the season total leaves out. */
  scoresRoles: boolean;
  lastGameweek: number | null;
  /** The eleven's codes; null while no lineup is open to set, when nobody is benched. */
  starting: ReadonlySet<number> | null;
  /** Each player's position marks, by his id (tactics/positionMarks.ts). */
  marks: ReadonlyMap<number, readonly PositionMark[]>;
  selected: number | null;
  onSelect(code: number): void;
}) {
  // The Last column's long word names the gameweek it shows, once there is one.
  const heads = {
    ...squadColumns,
    season: scoresRoles ? squadColumns.season : seasonPointsHead,
    last: lastGameweek === null ? squadColumns.last : { ...squadColumns.last, long: lastGameweekLong(lastGameweek) },
  };
  return (
    <div className="overflow-x-auto">
      <table aria-label={squadTableLabel(teamName)} className="w-full border-collapse">
        <ColumnHeads columns={heads} shown={COLUMNS} classOf={(column) => `${cellClasses(column)}${pinnedNameHead(column)}`} />
        <tbody>
          {rows.map((player, index) => (
            <SquadRow startsGroup={startsGroup(rows, index)} key={player.playerId} player={player} starts={starting === null || starting.has(player.playerId)} marks={marks.get(player.playerId) ?? []} isSelected={selected === player.playerId} onSelect={onSelect} />
          ))}
          {/* Data gone wrong, kept so it shows (#323): there's no player to fill the columns. */}
          {unheld.map((code) => (
            <tr key={code} className="border-t border-panel-rule">
              <th scope="row" colSpan={COLUMNS.length} className={`${cellClasses("player")} text-event`}>
                {unheldPlayerWords(code)}
              </th>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SquadRow({ player, startsGroup, starts, marks, isSelected, onSelect }: { player: Row; startsGroup: boolean; starts: boolean; marks: readonly PositionMark[]; isSelected: boolean; onSelect(code: number): void }) {
  return (
    <PlayerRow startsGroup={startsGroup} playerId={player.playerId} isSelected={isSelected} onSelect={onSelect}>
      {COLUMNS.map((column) => (
        <SquadCell key={column} column={column} player={player} starts={starts} marks={marks} isSelected={isSelected} onSelect={onSelect} />
      ))}
    </PlayerRow>
  );
}

/** One cell of a player's row. His name is the row's button, for the keyboard and screen readers;
 *  a tap anywhere on the row does the same. */
function SquadCell({ column, player, starts, marks, isSelected, onSelect }: { column: Column; player: Row; starts: boolean; marks: readonly PositionMark[]; isSelected: boolean; onSelect(code: number): void }) {
  const className = cellClasses(column);
  switch (column) {
    case "number":
      return <td className={`${className} text-muted`}>{player.number ?? ""}</td>;
    case "positions":
      return (
        <td className={`${className} whitespace-nowrap`}>
          <PositionChipRow positions={player.positions} />
        </td>
      );
    case "player":
      return <PlayerCell className={className} player={player} starts={starts} marks={marks} isSelected={isSelected} onSelect={onSelect} />;
    case "season":
      return <PointsFigure as="td" points={player.seasonPoints} why={noPointsWords} className={className} />;
    case "last":
      return <PointsFigure as="td" points={player.lastGameweekPoints} why={noPointsWords} className={className} />;
    case "next":
      return (
        <td className={`${cellClassOf(false)} py-1 lg:p-0 lg:pl-2`}>
          <NextMatches matches={player.nextFixtures} fills="centre" />
        </td>
      );
    default:
      return <StatCell className={className} stat={column} player={player} />;
  }
}

/** A player's row in any of the table's views: a tap on it opens his season panel. The first of a
 *  position group has a heavier rule over it. Picked, his pinned name keeps the row's tint, and on a
 *  phone draws its edge, which the row's own would slide away from. */
export function PlayerRow({ playerId, startsGroup, isSelected, onSelect, children }: { playerId: number; startsGroup: boolean; isSelected: boolean; onSelect(code: number): void; children: ReactNode }) {
  return (
    <tr
      {...TAKES_THE_TAP}
      onClick={() => onSelect(playerId)}
      aria-current={isSelected || undefined}
      className={`${startsGroup ? GROUP_START : SQUAD_ROW} cursor-pointer aria-current:bg-row-picked aria-current:shadow-current-edge max-lg:aria-current:shadow-none ${ROW_TINT.picked}`}
    >
      {children}
    </tr>
  );
}

/** His name, the row's button for the keyboard and screen readers, muted on the bench, with his
 *  club, his status chip's place, his position marks, and whether he has left the league. Pinned at
 *  the left (#4762); on a phone what follows his name runs on to a second line, so the figures keep
 *  most of the width. */
export function PlayerCell({ className, player, starts, marks, isSelected, onSelect }: { className: string; player: Row; starts: boolean; marks: readonly PositionMark[]; isSelected: boolean; onSelect(code: number): void }) {
  return (
    <th scope="row" className={`${className} ${PINNED.cell} left-0 max-lg:min-w-28 lg:whitespace-nowrap${isSelected ? " max-lg:shadow-current-edge" : ""}`}>
      <button
        type="button"
        aria-expanded={isSelected}
        aria-label={openPanelLabel(player.name)}
        onClick={(event) => {
          // The row's own tap would select him a second time.
          event.stopPropagation();
          onSelect(player.playerId);
        }}
        className={`inline-flex min-h-tap min-w-tap items-center text-lead font-semibold lg:min-h-0 lg:min-w-0 ${starts ? "text-fact" : "text-muted"}`}
      >
        {player.name}
        {!starts && <span className="sr-only">, {benchWords}</span>}
      </button>{" "}
      <ClubTag club={player.club} className="font-normal text-muted" />
      {hasChips(player) && " "}
      <StatusChip flag={player} className="size-3 align-middle" />
      <NotPlayingTag player={player} />
      <PositionMarks marks={marks} />
      <GoneWords player={player} className="block" />
    </th>
  );
}

function StatCell({ className, stat, player }: { className: string; stat: Stat; player: Row }) {
  // Saves are a keeper's: an outfield player's cell stays empty.
  if (stat === "saves" && !player.positions.includes(KEEPER_POSITION)) return <td className={className} />;
  if (player.stats === null) {
    return (
      <td className={className}>
        <Placeholder label={noStatsWords} className="h-4 w-full" />
      </td>
    );
  }
  return <td className={className}>{figureWords(player.stats[stat])}</td>;
}
