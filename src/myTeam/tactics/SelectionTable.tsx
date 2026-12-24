import type { DragEvent } from "react";
import { slotsSetIn } from "../../../convex/lineup/lineup";
import { roleIn, starterLabelOf, type Formation } from "../../../convex/lineup/roles";
import { menuGlyph } from "../../shared/controls/words";
import { cellClassOf, ColumnHeads } from "../../ui/ColumnHeads";
import { PositionChip } from "../../ui/PositionChip";
import { StarRating } from "../../ui/StarRating";
import { GuideTerm, useTermHover } from "../../ui/GuideTerm";
import { TERM_ENTRIES } from "../../guide/paths";
import { starsIn } from "../../../convex/stars/bestRole";
import type { SquadRow } from "../../../convex/squads/teamSquad";
import { StatusMark } from "../../ui/StatusMark";
import { Figure, NextMatches, NotPlayingTag } from "../SquadCells";
import { markOf } from "./focusMarks";
import { PositionMarks, positionMarksOf } from "./positionMarks";
import { benchBestRole, landingOf, positionsIn, starts, startersInOrder, type EditedLineup, type Landing, type RatingsOf, type SquadMember, type Starter } from "./lineupEdits";
import { startDrag, type Moving } from "./pitch/Pitch";
import {
  BEST_ROLE_HEAD,
  BENCH_TITLE,
  bestRoleExplained,
  benchPlaceLong,
  benchPlaceWords,
  blankWeekWords,
  emptyBenchWords,
  gameweekPointsColumn,
  landingSubject,
  ROLE_FIT_SUBJECT,
  roleLabel,
  selectionColumns,
  selectionTableLabel,
  swapInTableLabel,
} from "./words";

type Column = keyof typeof selectionColumns;
/** The approved Tactics picture's order: the slot's chip, the player, what he plays this gameweek,
 *  his points last gameweek and this season, his stars for the role and the role. The player is
 *  never a middle column (Craig, 23 Dec 2026). */
const COLUMNS: readonly Column[] = ["position", "player", "next", "gameweek", "season", "roleFit", "role"];
/** A phone keeps the chip, the player and his role, for room (plate.md, The phone). */
const DESK_ONLY: readonly Column[] = ["next", "gameweek", "season", "roleFit"];
/** The points columns, their figures on the right. */
const FIGURES: readonly Column[] = ["gameweek", "season"];
/** Each column's width on the desk, as the picture draws them; Role takes the rest. */
const DESK_WIDTHS: Record<Column, string> = { position: "lg:w-20", player: "lg:w-48", next: "lg:w-20", gameweek: "lg:w-13", season: "lg:w-14", roleFit: "lg:w-20", role: "" };
const cellClasses = (column: Column) => `${cellClassOf(!FIGURES.includes(column), DESK_ONLY.includes(column))} ${DESK_WIDTHS[column]}`;
/** The columns a phone keeps, so no cell there spans one it hides: a span past the last draws an
 *  empty column. */
const ON_A_PHONE = COLUMNS.length - DESK_ONLY.length;

/** Each squad player's row on the Squad tab's read (convex/squads/teamSquad.ts), by his code: his
 *  matches and points; undefined while it loads. */
export type SeasonOf = ReadonlyMap<number, SquadRow> | undefined;

/** A starter's row: him, and the cells the eleven stand in, which pick the roles his slot offers. */
type StarterPlace = { starter: Starter; formation: Formation };

/** The Selection table (the approved Tactics picture; plate.md, Tables and panels): the eleven back
 *  to front, each led by his slot's position chip and his name, then the bench in order under its
 *  own plate, each led by his place and his main position, with the role he'd play best there, muted. A tap on
 *  a player opens his panel, where Move is (no action column); a row drags onto the pitch. A player
 *  he can swap with is lit, and a tap or a drop on him swaps them (spec/05, Moving players); a bench
 *  player dropped on another bench row takes its place (spec/05 Auto-subs). A starter leaves the
 *  pitch only by a swap (Craig, 4 Nov 2026), so any other drop of one is refused, saying why. With
 *  a starter picked up, each lit bench row shows, beside his name, his stars for the role he'd land
 *  on in that starter's slot, and his Suits stays his own (spec/05, Moving players; Craig, 7 Nov
 *  2026, #11); `ratingsOf` gives those stars. `gameweek` is the one being picked for, and
 *  `lastGameweek` the one the points column names. */
export function SelectionTable({
  draft,
  squad,
  season,
  gameweek,
  lastGameweek,
  moving,
  onBenchAt,
  ratingsOf,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  season: SeasonOf;
  gameweek: number;
  /** Null before any has begun; undefined while it loads. */
  lastGameweek: number | null | undefined;
  moving: Moving;
  onBenchAt(playerCode: number, index: number): void;
  ratingsOf: RatingsOf;
}) {
  const { picked } = moving;
  const pickedStarts = picked !== null && starts(draft, picked.playerCode);
  const allowDrop = (event: DragEvent) => {
    if (pickedStarts) event.preventDefault();
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    if (pickedStarts) moving.onDrop("bench");
  };
  /** A bench player's swap for the starter picked up, where he is lit; null otherwise. */
  const landingOn = (playerCode: number) =>
    pickedStarts && moving.reach?.players.includes(playerCode) ? landingOf(draft, picked.playerCode, playerCode, ratingsOf, positionsIn(squad)) : null;
  const row = (playerCode: number, place: StarterPlace | { benchIndex: number }) => (
    <SelectionRow
      key={playerCode}
      player={squad.get(playerCode)!}
      season={season?.get(playerCode) ?? (season === undefined ? undefined : null)}
      gameweek={gameweek}
      place={place}
      onBenchAt={onBenchAt}
      moving={moving}
      pickedOnBench={picked !== null && !pickedStarts}
      landing={"benchIndex" in place ? landingOn(playerCode) : null}
    />
  );
  return (
    <table aria-label={selectionTableLabel} className="w-full border-collapse">
      <ColumnHeads columns={{ ...selectionColumns, gameweek: lastGameweek == null ? selectionColumns.gameweek : gameweekPointsColumn(lastGameweek) }} shown={COLUMNS} classOf={cellClasses} />
      <tbody>{startersInOrder(draft).map((starter) => row(starter.playerCode, { starter, formation: slotsSetIn(draft) }))}</tbody>
      <tbody onDragOver={allowDrop} onDrop={drop}>
        <tr className="bg-plate shadow-bevel-plate">
          <th scope="rowgroup" colSpan={ON_A_PHONE - 1} className="px-2 text-left font-bold">
            {BENCH_TITLE}
          </th>
          {DESK_ONLY.map((column) => (
            <td key={column} className={cellClasses(column)} />
          ))}
          <th scope="col" className={`${cellClasses("role")} font-bold`}>
            <GuideTerm entry={TERM_ENTRIES.bestRole} fallback={bestRoleExplained} className="text-inherit">
              {BEST_ROLE_HEAD}
            </GuideTerm>
          </th>
        </tr>
        {draft.bench.length === 0 ? (
          <tr>
            <td colSpan={ON_A_PHONE} className="px-2 text-muted">
              {emptyBenchWords}
            </td>
          </tr>
        ) : (
          draft.bench.map((playerCode, benchIndex) => row(playerCode, { benchIndex }))
        )}
      </tbody>
    </table>
  );
}

function SelectionRow({
  player,
  season,
  gameweek,
  place,
  onBenchAt,
  moving,
  pickedOnBench,
  landing,
}: {
  player: SquadMember;
  /** His row on the Squad tab's read: undefined while it loads, null where it has none (one the
   *  football sync doesn't hold). */
  season: SquadRow | null | undefined;
  gameweek: number;
  place: StarterPlace | { benchIndex: number };
  onBenchAt(playerCode: number, index: number): void;
  moving: Moving;
  /** Whether the player picked up is on the bench. */
  pickedOnBench: boolean;
  /** On a lit bench row with a starter picked up, his stars in that starter's slot; null elsewhere. */
  landing: Landing | null;
}) {
  const { picked } = moving;
  const shown = moving.selected === player.playerCode || picked?.playerCode === player.playerCode;
  const benchIndex = "benchIndex" in place ? place.benchIndex : null;
  const lit = moving.reach?.players.includes(player.playerCode) ?? false;
  const swapsWith = lit && picked !== null;
  // A bench player dragged onto another bench row takes its place; any other drop on another row
  // swaps the two where they may, or is refused, saying why (#1022).
  const takesDrop = picked !== null && picked.playerCode !== player.playerCode;
  const allowDrop = (event: DragEvent) => {
    if (takesDrop) event.preventDefault();
  };
  const drop = (event: DragEvent) => {
    if (!takesDrop) return;
    event.preventDefault();
    event.stopPropagation();
    if (pickedOnBench && benchIndex !== null) onBenchAt(picked.playerCode, benchIndex);
    else moving.onDrop({ playerCode: player.playerCode });
  };
  return (
    <tr
      draggable
      onDragStart={(event) => startDrag(event, player.playerCode, moving)}
      onDragEnd={moving.onDragEnd}
      onDragOver={allowDrop}
      onDrop={drop}
      aria-current={shown || undefined}
      className={`border-t border-panel-rule aria-current:bg-name-plate aria-current:shadow-current-edge lg:h-row ${swapsWith ? "outline-2 -outline-offset-2 outline-dashed outline-pitch-line" : ""}`}
    >
      <td className={cellClasses("position")}>
        <PositionCell player={player} place={place} />
      </td>
      <th scope="row" className={`${cellClasses("player")} font-normal whitespace-nowrap`}>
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
        {landing !== null && (
          <span className="ml-2 inline-flex align-middle">
            <StarRating stars={landing.stars} subject={landingSubject(player.name, landing.role.name)} />
          </span>
        )}
        {/* A phone leaves out the club and the status, for the role's room (plate.md, The phone). */}
        {player.clubShortName !== null && <span className="ml-1 text-muted max-sm:hidden">{player.clubShortName}</span>}
        <StatusMark flag={player} className="ml-1 size-3 align-middle max-sm:hidden" />
        <NotPlayingTag player={player} />
        <PositionMarks marks={positionMarksOf(player, "starter" in place ? place.starter : null)} />
      </th>
      <td className={`${cellClasses("next")} lg:p-0 lg:pr-px`}>
        {season != null && <NextMatches matches={matchesIn(season, gameweek)} none={blankWeekWords} fills />}
      </td>
      <td className={cellClasses("gameweek")}>
        <Figure points={season?.lastGameweekPoints} />
      </td>
      <td className={cellClasses("season")}>
        <Figure points={season?.seasonPoints} />
      </td>
      <td className={cellClasses("roleFit")}>
        <RoleFit player={player} place={place} />
      </td>
      <td className={cellClasses("role")}>
        {"starter" in place ? <RoleButton player={player} starter={place.starter} onRoleCard={moving.onRoleCard} /> : <span className="text-muted">{benchBestRole(player)?.role.name}</span>}
      </td>
    </tr>
  );
}

/** His club's matches in the gameweek being picked for, any with no kickoff time too: two in a
 *  double gameweek, none in a blank one (spec/05 What the pitch shows, `S05.63`). */
const matchesIn = (season: SquadRow, gameweek: number) => season.schedule.filter((match) => match.gameweek === gameweek);

/** His stars for the role he plays in his slot; on the bench, for his best role at his main
 *  position's slot, the role the Best role column names (spec/05 Roles; the approved Tactics
 *  picture). Nothing for a bench player with no position that has a slot. */
function RoleFit({ player, place }: { player: SquadMember; place: StarterPlace | { benchIndex: number } }) {
  const rated = "starter" in place ? { cell: place.starter, role: roleIn(place.starter, place.starter.role) } : benchBestRole(player);
  return rated === undefined ? null : <StarRating stars={starsIn(rated.cell, rated.role.key, player.stars)} subject={ROLE_FIT_SUBJECT} />;
}

/** A starter's slot chip; a bench player's place, then his main position's chip. */
function PositionCell({ player, place }: { player: SquadMember; place: { starter: Starter } | { benchIndex: number } }) {
  // The eleven's chips stand under the bench's, whose places come before them.
  if ("starter" in place) {
    return (
      <span className="lg:pl-6.5">
        <PositionChip label={starterLabelOf(place.starter)} />
      </span>
    );
  }
  const main = player.positions[0];
  return (
    <span className="inline-flex items-center gap-0.5">
      <abbr title={benchPlaceLong(place.benchIndex)} className="w-6 shrink-0 font-bold text-muted no-underline">
        {benchPlaceWords(place.benchIndex)}
      </abbr>
      {main !== undefined && <PositionChip label={main} />}
    </span>
  );
}

/** A starter's Role ▾: his role, which opens his role card, where another his slot offers is picked
 *  (spec/05 Roles; #848). */
function RoleButton({ player, starter, onRoleCard }: { player: SquadMember; starter: Starter; onRoleCard(playerCode: number): void }) {
  const role = roleIn(starter, starter.role).name;
  // A button opening the role card, so the Roles Guide entry is its hover alone (#3196).
  const hover = useTermHover(TERM_ENTRIES.roles);
  return (
    <button
      type="button"
      aria-label={roleLabel(player.name, role)}
      title={hover}
      {...markOf("role", player.playerCode)}
      onClick={() => onRoleCard(player.playerCode)}
      className="flex min-h-tap max-w-full items-center gap-1.5 text-left text-lead lg:min-h-0"
    >
      {role}
      <span aria-hidden="true" className="text-soft">
        {menuGlyph}
      </span>
    </button>
  );
}
