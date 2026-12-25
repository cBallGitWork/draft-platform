import { bidsClosedAt } from "../../convex/waivers/runsAhead";
import { OwnerName } from "../ui/OwnerName";
import type { ListedPlayer } from "./seam";
import { onWaiversWords } from "./words";

/** Who holds a player, wherever Scouting's list, panel, Compare and shortlist say it: his team, "Released" with
 *  when bids on him settle or, at the screen's `minute`, that they have closed (S08.39), or a muted
 *  "Free agent". */
export function HeldBy({ player, minute }: { player: Pick<ListedPlayer, "ownerTeamName" | "onWaivers">; minute: number }) {
  if (player.onWaivers === null) return <OwnerName teamName={player.ownerTeamName} />;
  const { firstRun } = player.onWaivers;
  return onWaiversWords(firstRun, bidsClosedAt(firstRun, minute));
}
