import { ClubTag } from "../../ui/ClubName";
import { cellClassOf } from "../../ui/ColumnHeads";
import { PositionChip } from "../../ui/PositionChip";
import type { PendingClaim } from "./seam";
import { failsIfWords, freePlaceWords } from "./words";

// The cells both claims tables share (#1200): a player's chip and name, and who a claim drops.

type Player = PendingClaim["claim"];

const LEFT: readonly string[] = ["handle", "rank", "positions", "claim", "run", "drop", "in", "out"];
/** Columns the phone leaves out, and the drop's chip with them, so a row fits its width; the player card holds both. */
const DESK_ONLY: readonly string[] = ["positions", "points"];
/** The narrow columns' widths on the desk, as the picture draws them; who goes out takes the rest. */
const DESK_WIDTHS: Readonly<Record<string, string>> = { handle: "lg:w-10", rank: "lg:w-14", positions: "lg:w-12", in: "lg:w-60", claim: "lg:w-60", points: "lg:w-14" };
/** A claims table's cell classes, a head lining up with the cells under it. */
export const claimCellClass = (column: string) => `${cellClassOf(LEFT.includes(column), DESK_ONLY.includes(column))} ${DESK_WIDTHS[column] ?? ""}`;
/** A group's row: a run's, or a team's under Every team. */
export const GROUP_ROW = "h-row border-t border-panel-rule bg-row-lit";
/** A bid's row: the picture's 28px on the desk, a player's one line. */
export const CLAIM_ROW = "border-t border-panel-rule lg:h-row";

/** A player as a row names him: his name, his club's mark and its letters. */
export function PlayerName({ player }: { player: Player }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="font-semibold text-lead">{player.playerName}</span>
      {/* A space between his name and club for whatever reads the words, as the gap draws one. */}{" "}
      <ClubTag club={player.club} className="font-normal text-soft" />
    </span>
  );
}

/** His first position's chip, or nothing before any feed names one. */
export function Chip({ player }: { player: Player }) {
  const position = player.positions[0];
  return position === undefined ? null : <PositionChip label={position} />;
}

/** Who goes if the claim succeeds, or a free place, and whether an earlier claim in its run drops
 *  him too, so this one fails if that one wins. */
export function DropCell({ drop, clash }: { drop: Player | null; clash: number | null }) {
  if (drop === null) return <span className="text-soft">{freePlaceWords}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 lg:flex-nowrap">
      <span className="hidden sm:inline">
        <Chip player={drop} />
      </span>
      <PlayerName player={drop} />
      {clash !== null && <FailsChip clash={clash} />}
    </span>
  );
}

/** "Fails if bid 1 goes through": an earlier claim in the run drops the same player. */
export function FailsChip({ clash }: { clash: number }) {
  return <span className="bg-event px-1 whitespace-nowrap text-ground">{failsIfWords(clash)}</span>;
}
