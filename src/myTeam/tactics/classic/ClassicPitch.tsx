import type { DragEvent } from "react";
import { AREAS } from "../../../../convex/lineup/pitch";
import { STARTER_COUNT } from "../../../../convex/lineup/lineup";
import { LINE_NAMES, type Line } from "../../../../convex/shared/lineNames";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { plateNamesOf } from "../../../ui/pitch/plateNames";
import { rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { Shirt } from "../../../ui/pitch/Shirt";
import { lineFillOf } from "../../../ui/PositionChip";
import { StatusChip } from "../../../ui/StatusChip";
import { markOf } from "../focusMarks";
import type { EditedLineup, SquadMember } from "../lineupEdits";
import { startDrag } from "../pitch/Pitch";
import { pitchLabel, swapOnPitchLabel } from "../words";
import { classicOrder, linesIn, rowOf } from "./classicMoves";
import { bringOnLabel, cantSwapLabel, classicOnPitchLabel } from "./words";

/** Top to bottom as the pitch is drawn: forwards first. */
const LINES_DRAWN = LINE_NAMES.toReversed();
/** Five equal rows, one to a position, whoever stands in them. */
const FIVE_ROWS = rowLayoutOf(AREAS.filter((area) => area !== "defensiveMidfield").map((area) => ({ area })));

/** Who is in hand on a classic league's Tactics tab, and what a tap or a drop does with him. */
export interface ClassicMoving {
  picked: SquadMember | null;
  /** Whether the player in hand is on the bench. */
  pickedOnBench: boolean;
  /** Everyone he can swap with, lit on the pitch alone (Craig, 2 Dec 2026). */
  reach: ReadonlySet<number>;
  /** Whether he can take an empty place, with the eleven a man short. */
  comesOn: boolean;
  /** The player whose panel is open. */
  selected: number | null;
  onSelect(playerCode: number): void;
  onGrab(playerCode: number): void;
  /** The player in hand swapped with this one, or refused, in words. */
  onSwap(playerCode: number): void;
  onBringOn(): void;
  onDragEnd(): void;
}

/** A classic league's pitch (the approved classic Tactics picture; spec/22): five equal rows, each
 *  position's men spread evenly along it, whatever slot the lineup holds them in. */
export function ClassicPitch({ draft, squad, moving }: { draft: EditedLineup; squad: ReadonlyMap<number, SquadMember>; moving: ClassicMoving }) {
  const lineOf = linesIn(squad);
  const order = classicOrder(draft, lineOf);
  const plates = plateNamesOf(order.map(({ playerCode }) => squad.get(playerCode)!.name));
  const plateNames = new Map(order.map(({ playerCode }, index) => [playerCode, plates[index]!]));
  const { picked } = moving;
  return (
    <div role="group" aria-label={pitchLabel} className="pitch relative mx-auto grid grid-rows-5">
      <PitchLines rows={FIVE_ROWS} />
      {LINES_DRAWN.map((line) => (
        <div key={line} className="relative flex min-h-0 items-center">
          {order
            .filter((starter) => rowOf(starter, lineOf) === line)
            .map(({ playerCode }) => (
              <ClassicBlock key={playerCode} player={squad.get(playerCode)!} plateName={plateNames.get(playerCode)!} moving={moving} />
            ))}
          {picked !== null && moving.comesOn && draft.starters.length < STARTER_COUNT && picked.line === line && <EmptyPlace name={picked.name} onBringOn={moving.onBringOn} />}
        </div>
      ))}
    </div>
  );
}

/** Lets a drop land here while `takes` holds, and answers it with `onTake`. */
const dropTarget = (takes: boolean, onTake: () => void) => ({
  onDragOver: (event: DragEvent) => {
    if (takes) event.preventDefault();
  },
  onDrop: (event: DragEvent) => {
    if (!takes) return;
    event.preventDefault();
    onTake();
  },
});

/** The box round a man, dashed where the one in hand can swap with him and solid while his own
 *  panel is open. */
const BOX = "outline-2 outline-offset-1 outline-pitch-line";

/** A man on a classic pitch: his shirt with his status beside it, and his name over a rule in his
 *  position's colour. A tap opens his panel and picks him up; with a bench player in hand it swaps
 *  the two, or says which limit stops it. */
function ClassicBlock({ player, plateName, moving }: { player: SquadMember; plateName: string; moving: ClassicMoving }) {
  const { picked, pickedOnBench } = moving;
  const line: Line | null = player.line ?? null;
  const isSelected = moving.selected === player.playerCode;
  const lit = pickedOnBench && moving.reach.has(player.playerCode);
  // Every bit of text the block shows, in its order, starts its name (WCAG 2.5.3; S12.14).
  const shown = [player.number, plateName, plateName === player.name ? null : player.name].filter((bit) => bit !== null).join(" ");
  const label = picked === null || !pickedOnBench ? classicOnPitchLabel(shown, line) : lit ? swapOnPitchLabel(shown, picked.name, player.name) : cantSwapLabel(shown, picked.name);
  return (
    <div {...dropTarget(pickedOnBench, () => moving.onSwap(player.playerCode))} className="flex min-w-0 grow basis-0 justify-center px-1">
      <button
        type="button"
        draggable
        {...markOf("player", player.playerCode)}
        aria-pressed={isSelected}
        aria-label={label}
        onClick={() => (pickedOnBench ? moving.onSwap(player.playerCode) : moving.onSelect(player.playerCode))}
        onDragStart={(event) => startDrag(event, player.playerCode, moving)}
        onDragEnd={moving.onDragEnd}
        className={`flex w-full max-w-20 min-w-0 cursor-grab flex-col items-stretch ${lit ? `${BOX} outline-dashed` : isSelected ? BOX : ""}`}
      >
        <span className="flex justify-center">
          <span className="relative flex">
            <Shirt number={player.number} clubCode={player.clubCode} goalkeeper={line === "GK"} size="size-pitch-shirt" />
            <StatusChip flag={player} className="absolute top-0 left-full size-3" stacked />
          </span>
        </span>{" "}
        <span title={player.name} className="bg-name-plate px-px py-px text-center leading-pitch-role font-semibold text-balance wrap-anywhere">
          {plateName}
        </span>
        <span aria-hidden="true" className={`h-1 ${line === null ? "bg-muted" : lineFillOf(line)}`} />
      </button>
    </div>
  );
}

/** A place nobody holds, with the eleven a man short: the player in hand comes on into it. */
function EmptyPlace({ name, onBringOn }: { name: string; onBringOn(): void }) {
  return (
    <div {...dropTarget(true, onBringOn)} className="flex min-w-0 grow basis-0 justify-center px-1">
      <button type="button" aria-label={bringOnLabel(name)} onClick={onBringOn} className={`min-h-tap w-full max-w-20 ${BOX} outline-dashed`} />
    </div>
  );
}
