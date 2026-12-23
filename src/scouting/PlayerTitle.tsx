import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import { ClubTag } from "../ui/ClubName";
import { PositionChip } from "../ui/PositionChip";
import { ShortlistStar } from "../ui/StarRating";
import { HeldBy } from "./HeldBy";
import type { ListedPlayer } from "./seam";
import { shortlistedLabel } from "./words";

/** The title of a panel about one player (the approved picture): his position's chip, his name or
 *  what the panel is on him (`children`), the star while he is on the manager's shortlist, his club
 *  and who holds him at the screen's `minute`. */
export function PlayerTitle({ player, shortlisted = false, minute, children }: { player: ListedPlayer; shortlisted?: boolean; minute: number; children: string }) {
  const main = cardOpensAt(player.positions);
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      {main !== null && <PositionChip label={main} />}
      <span title={player.fullName}>{children}</span>
      {shortlisted && <ShortlistStar label={shortlistedLabel} />}
      <ClubTag club={player.club} className="text-data font-normal text-soft" />
      <span className="text-data font-normal">
        <HeldBy player={player} minute={minute} />
      </span>
    </span>
  );
}
