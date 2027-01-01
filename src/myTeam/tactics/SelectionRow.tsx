import type { ReactNode } from "react";
import type { SquadRow } from "../../../convex/squads/teamSquad";
import { cellClassOf } from "../../ui/ColumnHeads";
import { StatusChip } from "../../ui/StatusChip";
import { Figure, GoneWords, NextMatches, NotPlayingTag } from "../SquadCells";
import { markOf } from "./focusMarks";
import type { SquadMember } from "./lineupEdits";
import { dropTarget, startDrag, type Moving } from "./pitch/moving";
import { benchPlaceLong, benchPlaceWords, blankWeekWords, type selectionColumns, swapInTableLabel } from "./words";

// A row of the Selection table and its columns, drawn alike in every league (the approved Tactics
// pictures): ./SelectionTable.tsx adds his stars and role, and a classic league's table
// (classic/ClassicSelection.tsx) stops at his points.

type Column = keyof typeof selectionColumns;
/** The points columns, their figures on the right. */
const FIGURES: readonly Column[] = ["gameweek", "season"];
/** Each column's width on the desk, as the picture draws them; one with none takes the rest. */
const DESK_WIDTHS: Record<Column, string> = { position: "lg:w-20", player: "lg:w-48", next: "lg:w-20", gameweek: "lg:w-13", season: "lg:w-14", roleFit: "lg:w-20", role: "" };

/** His name and every tag after it: on the desk as wide as they need up to what the table has room
 *  for at 1440, then the tags drop to a second line, so a man with several never widens it (S06.27). */
const NAME_AND_TAGS = "lg:w-max lg:max-w-52 lg:whitespace-normal";

/** Which columns a table shows, in its order; `deskOnly` are left out on a phone, for room, and
 *  `takesTheRest` is the one as wide as the others leave. */
export interface TableColumns {
  shown: readonly Column[];
  deskOnly: readonly Column[];
  takesTheRest: Column;
}
export const cellClassesIn = ({ deskOnly, takesTheRest }: TableColumns, column: Column) =>
  `${cellClassOf(!FIGURES.includes(column), deskOnly.includes(column))} ${column === takesTheRest ? "" : DESK_WIDTHS[column]}`;
/** The columns a phone keeps, so no cell there spans one it hides: a span past the last draws an
 *  empty column. */
export const spanOnAPhone = ({ shown, deskOnly }: TableColumns) => shown.length - deskOnly.length;

/** Each squad player's row on the Squad tab's read (convex/squads/teamSquad.ts), by his code: his
 *  matches and points; undefined while it loads. */
export type SeasonOf = ReadonlyMap<number, SquadRow> | undefined;
/** His row on it: undefined while it loads, null where he has none (one the football sync doesn't
 *  hold). */
export const seasonRowIn = (season: SeasonOf, playerCode: number) => season?.get(playerCode) ?? (season === undefined ? undefined : null);

/** His club's matches in the gameweek being picked for, any with no kickoff time too: two in a
 *  double gameweek, none in a blank one (spec/05 What the pitch shows, `S05.63`). */
export const matchesIn = (season: SquadRow, gameweek: number) => season.schedule.filter((match) => match.gameweek === gameweek);

/** One player's row: his place and position, his name, his next match and his points, then the
 *  table's own cells. A tap on his name opens his panel and picks him up; one the player picked up
 *  can swap with is lit, dashed, and a tap or a drop on him swaps them. A bench player dragged onto
 *  another bench row takes its place; any other drop swaps the two where they may, or is refused,
 *  saying why (#1022). */
export function SelectionRow({
  player,
  season,
  gameweek,
  benchIndex,
  columns,
  chip,
  besideName,
  marks,
  moving,
  pickedOnBench,
  onBenchAt,
  children,
}: {
  player: SquadMember;
  season: SquadRow | null | undefined;
  gameweek: number;
  /** His place in the bench order; null for a starter. */
  benchIndex: number | null;
  columns: TableColumns;
  /** The chip of his position. */
  chip: ReactNode;
  /** What follows his name, before his club; and after his status. */
  besideName?: ReactNode;
  marks?: ReactNode;
  moving: Moving;
  /** Whether the player picked up is on the bench. */
  pickedOnBench: boolean;
  onBenchAt(playerCode: number, index: number): void;
  children?: ReactNode;
}) {
  const { picked } = moving;
  const shown = moving.selected === player.playerCode || picked?.playerCode === player.playerCode;
  const swapsWith = (moving.reach?.players.includes(player.playerCode) ?? false) && picked !== null;
  const drop = () => {
    if (picked !== null && pickedOnBench && benchIndex !== null) onBenchAt(picked.playerCode, benchIndex);
    else moving.onDrop({ playerCode: player.playerCode });
  };
  const cellClasses = (column: Column) => cellClassesIn(columns, column);
  return (
    <tr
      draggable
      onDragStart={(event) => startDrag(event, player.playerCode, moving)}
      onDragEnd={moving.onDragEnd}
      {...dropTarget(picked !== null && picked.playerCode !== player.playerCode, drop)}
      aria-current={shown || undefined}
      className={`border-t border-panel-rule aria-current:bg-row-picked aria-current:shadow-current-edge lg:h-row ${swapsWith ? "outline-2 -outline-offset-2 outline-dashed outline-pitch-line" : ""}`}
    >
      <td className={cellClasses("position")}>
        {/* The eleven's chips stand under the bench's, whose places come before them. */}
        {benchIndex === null ? (
          <span className="lg:pl-6.5">{chip}</span>
        ) : (
          <span className="inline-flex items-center gap-0.5">
            <abbr title={benchPlaceLong(benchIndex)} className="w-6 shrink-0 font-bold text-muted no-underline">
              {benchPlaceWords(benchIndex)}
            </abbr>
            {chip}
          </span>
        )}
      </td>
      <th scope="row" className={`${cellClasses("player")} font-normal whitespace-nowrap`}>
        <div className={NAME_AND_TAGS}>
          <button
            type="button"
            {...(benchIndex !== null ? markOf("player", player.playerCode) : {})}
            aria-pressed={swapsWith ? undefined : moving.selected === player.playerCode}
            aria-label={swapsWith ? swapInTableLabel(picked.name, player.name) : undefined}
            onClick={() => (swapsWith ? moving.onSwap(player.playerCode) : moving.onSelect(player.playerCode))}
            className={`inline-flex min-h-tap min-w-tap items-center text-lead font-semibold lg:min-h-0 lg:min-w-0 ${player.unheld ? "max-w-error-name text-event lg:max-w-none" : benchIndex !== null ? "text-muted" : ""}`}
          >
            {player.name}
          </button>
          {besideName}
          {/* A phone leaves out the club, for the role's room (plate.md, The phone), never who is out. */}
          {player.clubShortName !== null && <span className="ml-1 text-muted max-sm:hidden">{player.clubShortName}</span>}
          <StatusChip flag={player} className="ml-1 size-3 align-middle" />
          <NotPlayingTag player={player} />
          <GoneWords player={player} className="ml-1" />
          {marks}
        </div>
      </th>
      <td className={`${cellClasses("next")} lg:p-0 lg:pr-px`}>
        <NextMatches matches={season === null ? [] : season && matchesIn(season, gameweek)} none={blankWeekWords} fills="left" />
      </td>
      <td className={cellClasses("gameweek")}>
        <Figure points={season === null ? null : season?.lastGameweekPoints} />
      </td>
      <td className={cellClasses("season")}>
        <Figure points={season === null ? null : season?.seasonPoints} />
      </td>
      {children}
    </tr>
  );
}
