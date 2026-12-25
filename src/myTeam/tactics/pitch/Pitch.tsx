import type { CSSProperties, DragEvent } from "react";
import { cellKey, GOALKEEPER_AREA, LANES, sameCell, type Cell } from "../../../../convex/lineup/pitch";
import { chipColoursOf } from "../../../ui/PositionChip";
import { shownPosition } from "../../../../convex/positions/positionTables";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { RoleRuns } from "../../../ui/pitch/RoleRuns";
import { cellGridOf, EVEN_ROWS, ROWS_DRAWN, rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { Shirt } from "../../../ui/pitch/Shirt";
import { StarRating } from "../../../ui/StarRating";
import { StatusChip } from "../../../ui/StatusChip";
import { menuGlyph } from "../../../shared/controls/words";
import { markOf } from "../focusMarks";
import { pitchChipOf, type PitchChip } from "./pitchChip";
import { plateNamesOf } from "../../../ui/pitch/plateNames";
import type { RoleRun } from "../../../../convex/scoring/scoringSet";
import { landingOf, positionsIn, standingIn, type EditedLineup, type Landing, type RatingsOf, type SquadMember } from "../lineupEdits";
import type { DropTarget, Reach } from "../swaps";
import { emptySlotLabel, landingSubject, pitchLabel, playerOnPitchLabel, swapOnPitchLabel } from "../words";

// The Tactics tab's pitch (#14; spec/05, The pitch): six areas by five lanes, attack at the top, CM
// style, the rows nobody stands in closed up (src/ui/pitch/rowLayout.ts). Presets only (Craig, 1 Nov 2026; #1022): a player is moved by picking him up (Move, in his
// panel) and then tapping a lit player to swap with, or by dragging him onto one; a drop anywhere
// else is refused, and the page says why.

/** The pitch's cells with every row an equal share of its length, as the formation window's
 *  thumbnails draw them; a pitch with players on it shares its length among the rows they stand in
 *  (src/ui/pitch/rowLayout.ts). Its shape is the CSS `pitch`'s. */
export const CELL_GRID: CSSProperties = cellGridOf(EVEN_ROWS);

/** Who is picked up and how to move him: the page holds it, as the squad beside picks up too. */
export type Moving = {
  picked: SquadMember | null;
  /** Where the player picked up can go, lit; null with nobody picked up. */
  reach: Reach | null;
  /** The player whose panel is open, tapped on the pitch or in a row; null with none. */
  selected: number | null;
  /** A click, a tap or Enter on a player: opens his panel and picks him up, or on the player in
   *  hand, puts him down and closes it. */
  onSelect(playerCode: number): void;
  /** A drag starting: picks him up, whoever was. */
  onGrab(playerCode: number): void;
  /** Swapped with the player, on the pitch or the bench: a lit one tapped. */
  onSwap(playerCode: number): void;
  /** The player picked up dropped on a cell of the pitch, on a player in the Selection table, or on
   *  the bench's plate: swapped where he may be, the refusal said where not. */
  onDrop(target: DropTarget): void;
  onDragEnd(): void;
  /** A starter's role, on the pitch or in his row: opens his role card (spec/05 Roles; #848). */
  onRoleCard(playerCode: number): void;
};

/** Every drag carries the player's code, as some browsers start no drag without data. */
export function startDrag(event: DragEvent, playerCode: number, moving: Pick<Moving, "onGrab">) {
  event.dataTransfer.setData("text/plain", String(playerCode));
  event.dataTransfer.effectAllowed = "move";
  moving.onGrab(playerCode);
}

/** `slots` are the cells of the preset last picked, if any: those still empty are marked, the
 *  shape's slots nobody fills (spec/05). `runs` are the roles' runs in the site's scoring set, and
 *  `runsShown` the desk's switch for them (spec/05 Runs).
 *  `ratingsOf` gives the stars a lit player shows for the swap (#11). */
export function Pitch({
  draft,
  squad,
  moving,
  slots,
  runs,
  runsShown,
  ratingsOf,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  moving: Moving;
  slots: readonly Cell[];
  runs: readonly RoleRun[];
  runsShown: boolean;
  ratingsOf: RatingsOf;
}) {
  const { picked, reach } = moving;
  const isSlot = (cell: Cell) => slots.some((slot) => sameCell(slot, cell));
  /** The swap a lit player shows; null on one who isn't lit. */
  const landingOn = (playerCode: number) =>
    picked === null || reach === null || !reach.players.includes(playerCode) ? null : landingOf(draft, picked.playerCode, playerCode, ratingsOf, positionsIn(squad));
  const rows = rowLayoutOf([...draft.starters, ...slots]);
  const starters = draft.starters.flatMap(({ playerCode }) => squad.get(playerCode) ?? []);
  const plates = plateNamesOf(starters.map(({ name }) => name));
  const plateNames = new Map(starters.map(({ playerCode }, index) => [playerCode, plates[index]!]));
  // A starter picked up has his name on his plate already; a bench player's stands on no other.
  const pickedPlate = picked === null ? null : (plateNames.get(picked.playerCode) ?? plateNamesOf([picked.name])[0]!);
  return (
    <div role="group" aria-label={pitchLabel} style={cellGridOf(rows)} className="pitch relative mx-auto grid">
      <PitchLines rows={rows} />
      <RoleRuns starters={draft.starters} runs={runs} rows={rows} tapped={picked?.playerCode ?? moving.selected} switchedOn={runsShown} />
      {ROWS_DRAWN.flatMap((area) =>
        LANES.map((lane) => {
          const cell = { area, lane };
          const standing = standingIn(draft, cell);
          const player = standing && squad.get(standing.playerCode);
          // A starter missing from his squad is a broken lineup: say so, never draw an empty cell.
          if (standing !== undefined && player === undefined) throw new Error(`Starter ${standing.playerCode} is not in the squad`);
          // Any cell takes the drop of the player picked up, so a refused one can say why (#1022);
          // his own cell is no move.
          const takesDrop = picked !== null && standing?.playerCode !== picked.playerCode;
          const allowDrop = (event: DragEvent) => {
            if (takesDrop) event.preventDefault();
          };
          const drop = (event: DragEvent) => {
            event.preventDefault();
            if (takesDrop) moving.onDrop({ cell });
          };
          return (
            <div key={cellKey(cell)} onDragOver={allowDrop} onDrop={drop} className="relative flex min-h-0 min-w-0 items-center justify-center p-0.5">
              {standing !== undefined && player !== undefined ? (
                <PlayerBlock
                  player={player}
                  plateName={plateNames.get(player.playerCode)!}
                  pickedPlate={pickedPlate}
                  cell={cell}
                  chip={pitchChipOf(cell, standing.role)}
                  landing={landingOn(standing.playerCode)}
                  moving={moving}
                />
              ) : (
                isSlot(cell) && <div role="img" aria-label={emptySlotLabel(area, lane)} className="h-full w-full border border-dotted border-pitch-line" />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}

/** A player on the pitch (the approved Tactics picture; spec/05 What the pitch shows): his shirt,
 *  with his status beside it where he is out or doubtful (S05.58); his name plate, opening with his
 *  slot's position label ("ST Haaland": the position, never its side, so a sweeper or libero reads
 *  CB; Craig, 4 Nov 2026) and wrapping rather than ever cutting a name; and his role in his area's
 *  colour. All three are the tile's width, so two men side by side never overlap, five across
 *  included. His positions are in his name for screen readers. A tap opens his panel and picks him
 *  up, and his block is ringed while it is open; picked up, the plate turns white; one the player
 *  picked up can swap with is lit, dashed, and in his role's place shows the picked-up player's
 *  stars for the role he'd land on there, over his name (spec/05, Moving players; Craig, 7 Nov
 *  2026, #11), and a tap swaps them. `landing` is null on a player who isn't lit. */
function PlayerBlock({
  player,
  plateName,
  pickedPlate,
  cell,
  chip,
  landing,
  moving,
}: {
  player: SquadMember;
  plateName: string;
  /** The plate name of the player picked up, starter or bench; null with nobody picked up. */
  pickedPlate: string | null;
  cell: Cell;
  chip: PitchChip;
  landing: Landing | null;
  moving: Moving;
}) {
  const { picked } = moving;
  const isPicked = picked?.playerCode === player.playerCode;
  const isSelected = moving.selected === player.playerCode;
  const swapsWith = landing !== null && picked !== null;
  // Every bit of text the block shows, in its order, starts its name (WCAG 2.5.3; S12.14); the
  // names it may shorten, the role's and his own, come after them all (#2649).
  const slotLabel = shownPosition(chip.slotLabel);
  const visible = [player.number, slotLabel, plateName, swapsWith ? pickedPlate : chip.shortName];
  const inFull = [!swapsWith && chip.roleName !== chip.shortName ? chip.roleName : null, plateName !== player.name ? player.name : null];
  const shown = [...visible, ...inFull].filter((bit) => bit !== null).join(" ");
  return (
    <button
      type="button"
      draggable
      {...markOf("player", player.playerCode)}
      aria-pressed={isSelected}
      aria-label={swapsWith ? swapOnPitchLabel(shown, picked.name, player.name) : playerOnPitchLabel(shown, player.positions, cell.area, cell.lane)}
      onClick={(event) => {
        if (swapsWith) moving.onSwap(player.playerCode);
        // His role's chip opens his role card; the rest of him, his panel. A keyboard reaches the
        // card by his Role ▾ in the Selection table, as a block holds one button.
        else if (event.target instanceof Element && event.target.closest(`[${ROLE_CHIP_MARK}]`) !== null) moving.onRoleCard(player.playerCode);
        else moving.onSelect(player.playerCode);
      }}
      onDragStart={(event) => startDrag(event, player.playerCode, moving)}
      onDragEnd={moving.onDragEnd}
      className={`flex w-full min-w-0 cursor-grab flex-col items-stretch ${swapsWith ? "outline-2 -outline-offset-1 outline-dashed outline-pitch-line" : isSelected ? "outline-2 -outline-offset-1 outline-pitch-line" : ""}`}
    >
      {/* A space between each bit of text, so none runs into the next as one word (WCAG 2.5.3). */}
      <span className="flex justify-center">
        <span className="relative flex">
          <Shirt number={player.number} clubCode={player.clubCode} goalkeeper={cell.area === GOALKEEPER_AREA} size="size-pitch-shirt" />
          <StatusChip flag={player} className="absolute top-0 left-full size-3" stacked />
        </span>
      </span>{" "}
      <span title={player.name} className={`px-px py-px text-center leading-pitch-role font-semibold text-balance wrap-anywhere ${isPicked ? "bg-fact text-ground" : "bg-name-plate"}`}>
        <span data-slot-label className={`text-small font-bold ${isPicked ? "" : "text-soft"}`}>
          {slotLabel}
        </span>{" "}
        {plateName}
      </span>{" "}
      {swapsWith ? (
        <span className="flex min-h-7.5 flex-col items-center justify-center bg-name-plate px-0.5 text-small leading-pitch-chip text-soft">
          <StarRating stars={landing.stars} subject={landingSubject(picked.name, landing.role.name)} />
          <span className="text-center wrap-anywhere">{pickedPlate}</span>
        </span>
      ) : (
        <RoleChip chip={chip} />
      )}
    </button>
  );
}

/** The attribute marking a starter's role chip on the pitch, which opens his role card (#848). */
export const ROLE_CHIP_MARK = "data-role-chip";

/** The role's short name on his area's colour, over two lines where it needs them, and only past
 *  those cut, with its full name on hover (spec/05 `S05.62`, #2649). */
function RoleChip({ chip }: { chip: PitchChip }) {
  const { fill, ink } = chipColoursOf(chip.position);
  return (
    <span {...{ [ROLE_CHIP_MARK]: "" }} title={chip.roleName} className={`flex min-h-7.5 cursor-pointer items-center justify-center px-0.5 text-center text-small leading-pitch-chip font-semibold ${fill} ${ink}`}>
      <span className="line-clamp-2">
        {chip.shortName} <span aria-hidden="true">{menuGlyph}</span>
      </span>
    </span>
  );
}
