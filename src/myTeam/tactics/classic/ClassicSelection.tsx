import { ColumnHeads } from "../../../ui/ColumnHeads";
import { LineChip } from "../../../ui/PositionChip";
import { starts, type EditedLineup, type SquadMember } from "../lineupEdits";
import { dropTarget, type Moving } from "../pitch/moving";
import { cellClassesIn, SelectionRow, seasonRowIn, spanOnAPhone, type SeasonOf, type TableColumns } from "../SelectionRow";
import { BENCH_TITLE, emptyBenchWords, gameweekPointsColumn, selectionColumns, selectionTableLabel } from "../words";
import { classicOrder, linesIn } from "./classicMoves";
import { benchOrderWords } from "./words";

/** The regular table's columns up to his points (the approved classic picture): no stars or role,
 *  so a phone has room for his points. */
const COLUMNS: TableColumns = { shown: ["position", "player", "next", "gameweek", "season"], deskOnly: ["next"], takesTheRest: "player" };

/** A classic league's Selection table: the regular table's rows (../SelectionRow.tsx), the eleven
 *  back to front by position, then the bench in auto-sub order. */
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
  moving: Moving;
  onBenchAt(playerCode: number, index: number): void;
}) {
  const { picked } = moving;
  // A swap's dashed boxes show on the pitch only (Craig, 2 Dec 2026), so no row here is lit.
  const inRows: Moving = { ...moving, reach: null };
  const pickedStarts = picked !== null && starts(draft, picked.playerCode);
  const lineOf = linesIn(squad);
  const row = (playerCode: number, benchIndex: number | null) => {
    const line = lineOf(playerCode);
    const held = seasonRowIn(season, playerCode);
    return (
      <SelectionRow
        key={playerCode}
        player={squad.get(playerCode)!}
        // One with no position scores by no row yet, so his points are dashes (the approved picture).
        season={held && line === null ? { ...held, lastGameweekPoints: null, seasonPoints: null } : held}
        gameweek={gameweek}
        benchIndex={benchIndex}
        columns={COLUMNS}
        chip={<LineChip line={line} />}
        moving={inRows}
        pickedOnBench={picked !== null && !pickedStarts}
        onBenchAt={onBenchAt}
      />
    );
  };
  return (
    <table aria-label={selectionTableLabel} className="w-full border-collapse">
      <ColumnHeads
        columns={{ ...selectionColumns, gameweek: lastGameweek == null ? selectionColumns.gameweek : gameweekPointsColumn(lastGameweek) }}
        shown={COLUMNS.shown}
        classOf={(column) => cellClassesIn(COLUMNS, column)}
      />
      <tbody>{classicOrder(draft, lineOf).map(({ playerCode }) => row(playerCode, null))}</tbody>
      <tbody {...dropTarget(pickedStarts, () => moving.onDrop("bench"))}>
        <tr className="bg-plate shadow-bevel-plate">
          <th scope="rowgroup" colSpan={spanOnAPhone(COLUMNS)} className="px-2 text-left font-bold">
            {BENCH_TITLE} <span className="font-normal text-soft">{benchOrderWords}</span>
          </th>
          {/* The desk's last column, under the plate: it takes no width of its own. */}
          <td className="max-lg:hidden" />
        </tr>
        {draft.bench.length === 0 ? (
          <tr>
            <td colSpan={spanOnAPhone(COLUMNS)} className="px-2 text-muted">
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
