import type { DragEvent } from "react";
import type { SquadRow } from "../../../../convex/squads/teamSquad";
import { cellClassOf, ColumnHeads } from "../../../ui/ColumnHeads";
import { LineChip } from "../../../ui/PositionChip";
import { StatusChip } from "../../../ui/StatusChip";
import { Figure, NextMatches, NotPlayingTag } from "../../SquadCells";
import { markOf } from "../focusMarks";
import type { EditedLineup, SquadMember } from "../lineupEdits";
import { startDrag } from "../pitch/Pitch";
import type { SeasonOf } from "../SelectionTable";
import { BENCH_TITLE, benchPlaceLong, benchPlaceWords, blankWeekWords, emptyBenchWords, gameweekPointsColumn, selectionColumns, selectionTableLabel } from "../words";
import { classicOrder, linesIn } from "./classicMoves";
import type { ClassicMoving } from "./ClassicPitch";
import { benchOrderWords } from "./words";

/** The approved classic picture's columns: his position, the player, his next match and his points. */
const COLUMNS = ["position", "player", "next", "gameweek", "season"] as const;
type Column = (typeof COLUMNS)[number];
const FIGURES: readonly Column[] = ["gameweek", "season"];
/** A phone leaves out the next match, for the names' room; his panel has it. */
const DESK_ONLY: readonly Column[] = ["next"];
const DESK_WIDTHS: Record<Column, string> = { position: "lg:w-20", player: "", next: "lg:w-36", gameweek: "lg:w-18", season: "lg:w-18" };
const cellClasses = (column: Column) => `${cellClassOf(!FIGURES.includes(column), DESK_ONLY.includes(column))} ${DESK_WIDTHS[column]}`;

/** A classic league's Selection table: the eleven back to front by position, then the bench in
 *  auto-sub order. A tap on a player opens his panel and picks him up; who he can swap with is lit
 *  on the pitch alone (Craig, 2 Dec 2026). A row dragged onto one across the pitch and the bench
 *  swaps the two, and a bench row onto another takes its place. */
export function ClassicSelection({
  draft,
  squad,
  season,
  gameweek,
  lastGameweek,
  moving,
  onBenchAt,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  season: SeasonOf;
  /** The gameweek being set. */
  gameweek: number;
  /** The one the points column names: null before any has begun, undefined while it loads. */
  lastGameweek: number | null | undefined;
  moving: ClassicMoving;
  onBenchAt(playerCode: number, index: number): void;
}) {
  const row = (playerCode: number, benchIndex: number | null) => (
    <ClassicRow
      key={playerCode}
      player={squad.get(playerCode)!}
      season={season?.get(playerCode) ?? (season === undefined ? undefined : null)}
      gameweek={gameweek}
      benchIndex={benchIndex}
      moving={moving}
      onBenchAt={onBenchAt}
    />
  );
  return (
    <table aria-label={selectionTableLabel} className="w-full border-collapse">
      <ColumnHeads columns={{ ...selectionColumns, gameweek: lastGameweek == null ? selectionColumns.gameweek : gameweekPointsColumn(lastGameweek) }} shown={COLUMNS} classOf={cellClasses} />
      <tbody>{classicOrder(draft, linesIn(squad)).map(({ playerCode }) => row(playerCode, null))}</tbody>
      <tbody>
        <tr className="bg-plate shadow-bevel-plate">
          <th scope="rowgroup" colSpan={COLUMNS.length - DESK_ONLY.length} className="px-2 text-left font-bold">
            {BENCH_TITLE} <span className="font-normal text-soft">{benchOrderWords}</span>
          </th>
          {/* It fills the row under Season on the desk, so it takes no width of its own. */}
          {DESK_ONLY.map((column) => (
            <td key={column} className={cellClassOf(true, true)} />
          ))}
        </tr>
        {draft.bench.length === 0 ? (
          <tr>
            <td colSpan={COLUMNS.length - DESK_ONLY.length} className="px-2 text-muted">
              {emptyBenchWords}
            </td>
          </tr>
        ) : (
          draft.bench.map((playerCode, benchIndex) => row(playerCode, benchIndex))
        )}
      </tbody>
    </table>
  );
}

function ClassicRow({
  player,
  season,
  gameweek,
  benchIndex,
  moving,
  onBenchAt,
}: {
  player: SquadMember;
  /** His row on the Squad tab's read: undefined while it loads, null where it has none. */
  season: SquadRow | null | undefined;
  gameweek: number;
  /** His place in the bench order; null for a starter. */
  benchIndex: number | null;
  moving: ClassicMoving;
  onBenchAt(playerCode: number, index: number): void;
}) {
  const { picked, pickedOnBench } = moving;
  const line = player.line ?? null;
  const isShown = moving.selected === player.playerCode || picked?.playerCode === player.playerCode;
  // Two of the eleven are never swapped, so a starter's row takes nobody already starting.
  const takesDrop = picked !== null && picked.playerCode !== player.playerCode && (pickedOnBench || benchIndex !== null);
  const allowDrop = (event: DragEvent) => {
    if (takesDrop) event.preventDefault();
  };
  const drop = (event: DragEvent) => {
    if (!takesDrop) return;
    event.preventDefault();
    if (pickedOnBench && benchIndex !== null) onBenchAt(picked.playerCode, benchIndex);
    else moving.onSwap(player.playerCode);
  };
  // A man with no position scores by no row yet, so his points are dashes (the approved picture).
  const pointsOf = (points: number | null | undefined) => (line === null ? null : points);
  return (
    <tr
      draggable
      onDragStart={(event) => startDrag(event, player.playerCode, moving)}
      onDragEnd={moving.onDragEnd}
      onDragOver={allowDrop}
      onDrop={drop}
      aria-current={isShown || undefined}
      className="border-t border-panel-rule aria-current:bg-name-plate aria-current:shadow-current-edge lg:h-row"
    >
      <td className={cellClasses("position")}>
        <span className="inline-flex items-center gap-0.5">
          {/* The eleven's chips stand under the bench's, whose places come before them. */}
          {benchIndex === null ? (
            <span aria-hidden="true" className="w-6 shrink-0">
              &nbsp;
            </span>
          ) : (
            <abbr title={benchPlaceLong(benchIndex)} className="w-6 shrink-0 font-bold text-muted no-underline">
              {benchPlaceWords(benchIndex)}
            </abbr>
          )}
          <LineChip line={line} />
        </span>
      </td>
      <th scope="row" className={`${cellClasses("player")} font-normal`}>
        <button
          type="button"
          {...(benchIndex !== null ? markOf("player", player.playerCode) : {})}
          aria-pressed={moving.selected === player.playerCode}
          onClick={() => moving.onSelect(player.playerCode)}
          className={`inline-flex min-h-tap min-w-tap items-center text-left text-lead font-semibold lg:min-h-0 lg:min-w-0 ${player.unheld ? "text-event" : benchIndex !== null && !isShown ? "text-muted" : ""}`}
        >
          {player.name}
        </button>
        {player.clubShortName !== null && <span className="ml-1 text-muted">{player.clubShortName}</span>}
        <StatusChip flag={player} className="ml-1 size-3 align-middle" />
        <NotPlayingTag player={player} />
      </th>
      <td className={`${cellClasses("next")} lg:p-0 lg:pr-px`}>
        {season != null && <NextMatches matches={season.schedule.filter((match) => match.gameweek === gameweek)} none={blankWeekWords} fills />}
      </td>
      <td className={cellClasses("gameweek")}>
        <Figure points={pointsOf(season?.lastGameweekPoints)} />
      </td>
      <td className={cellClasses("season")}>
        <Figure points={pointsOf(season?.seasonPoints)} />
      </td>
    </tr>
  );
}
