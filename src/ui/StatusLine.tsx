import { statusLineWords, type HisFlag } from "../shared/words";
import { StatusChip } from "./StatusChip";

/** A player panel's line on a man out, doubtful or with no game, his chips and his mark's words, or
 *  his bookings' where the yellow card is his only chip (S12.8, S05.58, S05.60); none for one with
 *  no chip. `className` spaces it in its panel. */
export function StatusLine({ player, className = "px-3 py-1" }: { player: HisFlag; className?: string }) {
  const words = statusLineWords(player);
  if (words === null) return null;
  return (
    <p className={`flex items-center gap-2 ${className}`}>
      {/* A doubt's chip is a word, so it needs the room; a cross or a card is square. */}
      <StatusChip flag={player} className={`h-5 shrink-0 ${player.availability === "doubtful" ? "w-10" : "w-5"}`} />
      <span>{words}</span>
    </p>
  );
}
