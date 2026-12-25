import type { MouseEvent, ReactNode } from "react";
import { Shirt } from "../../../ui/pitch/Shirt";
import { StatusChip } from "../../../ui/StatusChip";
import { markOf } from "../focusMarks";
import type { SquadMember } from "../lineupEdits";
import { swapOnPitchLabel } from "../words";
import { startDrag, type Moving } from "./moving";

/** The dashed edge round a player the one picked up can swap with, or a place he can take. */
export const LIT_EDGE = "outline-2 -outline-offset-1 outline-dashed outline-pitch-line";
const SELECTED_EDGE = "outline-2 -outline-offset-1 outline-pitch-line";

/** A player on the pitch in either game mode (the approved Tactics pictures; spec/05 What the pitch
 *  shows): his shirt, with his status beside it where he is out or doubtful (S05.58), his name
 *  plate, and `children` under it: his role, or in classic mode his position's colour. A tap opens
 *  his panel and picks him up, and his block is ringed while it is open; picked up, the plate turns
 *  white; one the player picked up can swap with is `lit`, dashed, and a tap swaps them. */
export function PlayerBlock({
  player,
  plateName,
  slotLabel = null,
  goalkeeper,
  shown,
  label,
  lit,
  moving,
  onTap = () => moving.onSelect(player.playerCode),
  children,
}: {
  player: SquadMember;
  plateName: string;
  /** The position label that opens the plate, "ST Haaland"; null for none. */
  slotLabel?: string | null;
  goalkeeper: boolean;
  /** Every bit of text the block shows, in its order, which starts its name (WCAG 2.5.3; S12.14). */
  shown: string;
  /** His whole name for screen readers while he isn't lit. */
  label: string;
  lit: boolean;
  moving: Moving;
  /** A tap on him while he isn't lit. */
  onTap?: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  const { picked } = moving;
  const isPicked = picked?.playerCode === player.playerCode;
  const isSelected = moving.selected === player.playerCode;
  const swapsWith = lit && picked !== null;
  return (
    <button
      type="button"
      draggable
      {...markOf("player", player.playerCode)}
      aria-pressed={isSelected}
      aria-label={swapsWith ? swapOnPitchLabel(shown, picked.name, player.name) : label}
      onClick={(event) => (swapsWith ? moving.onSwap(player.playerCode) : onTap(event))}
      onDragStart={(event) => startDrag(event, player.playerCode, moving)}
      onDragEnd={moving.onDragEnd}
      className={`flex w-full min-w-0 cursor-grab flex-col items-stretch ${swapsWith ? LIT_EDGE : isSelected ? SELECTED_EDGE : ""}`}
    >
      {/* A space between each bit of text, so none runs into the next as one word (WCAG 2.5.3). */}
      <span className="flex justify-center">
        <span className="relative flex">
          <Shirt number={player.number} clubCode={player.clubCode} goalkeeper={goalkeeper} size="size-pitch-shirt" />
          <StatusChip flag={player} className="absolute top-0 left-full size-3" stacked />
        </span>
      </span>{" "}
      <span title={player.name} className={`px-px py-px text-center leading-pitch-role font-semibold text-balance wrap-anywhere ${isPicked ? "bg-fact text-ground" : "bg-name-plate"}`}>
        {slotLabel !== null && (
          <span data-slot-label className={`text-small font-bold ${isPicked ? "" : "text-soft"}`}>
            {slotLabel}
          </span>
        )}{" "}
        {plateName}
      </span>{" "}
      {children}
    </button>
  );
}
