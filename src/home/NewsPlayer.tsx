import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import { playerCardPath } from "../playerCard/paths";
import { ClubTag } from "../ui/ClubName";
import { PositionChip } from "../ui/PositionChip";
import type { NewsPlayer as Player } from "./seam";

const SHOWN = "inline-flex";
const DESK_ONLY = "hidden sm:inline-flex";

/** A player in a move, as the News tab names him: his position, his name and his club, the two it
 *  adds left out for a man the football data has lost. In the table a phone has room for his name
 *  alone; the detail, given the league, has all three there too, and his name opens his card. */
export function NewsPlayer({ player: { playerCode, playerName, position, club }, cardIn }: { player: Player; cardIn?: Id<"leagues"> }) {
  const inTable = cardIn === undefined;
  return (
    <span className="inline-flex items-center gap-1.5 sm:whitespace-nowrap">
      {position !== null && (
        <>
          <span className={inTable ? DESK_ONLY : SHOWN}>
            <PositionChip label={position} />
          </span>{" "}
        </>
      )}
      {inTable || club === null ? (
        playerName
      ) : (
        <Link to={playerCardPath(cardIn, playerCode)} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
          {playerName}
        </Link>
      )}
      {club !== null && (
        <>
          {" "}
          <span className={inTable ? DESK_ONLY : SHOWN}>
            <ClubTag club={club} className="inline-flex items-center text-soft" />
          </span>
        </>
      )}
    </span>
  );
}
