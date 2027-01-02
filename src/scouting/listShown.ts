import type { ListedPlayer, PlayersFilters, PlayersList } from "./seam";
import { emptyListWords, noneMatchWords } from "./words";

/** The selected player as the server now has him, whatever the filters keep (#1551), so a pickup,
 *  claim or drop that moves him out of the list still shows on his panel, with the list's period
 *  figures: the list's kept row, or his row in the list while the kept one is still another's. The
 *  row clicked stands in only until either loads; none once he has left the Premier League. A
 *  null kept is read as his only once his row is not in the list, since while a newly selected
 *  player's list loads the last one, kept for whoever was selected before, stays up. */
export function liveSelected(selected: ListedPlayer | null, list: PlayersList | undefined): ListedPlayer | null {
  if (selected === null) return null;
  if (list?.kept?.playerId === selected.playerId) return list.kept;
  const listed = list?.players.find(({ playerId }) => playerId === selected.playerId);
  if (listed !== undefined) return listed;
  return list?.kept === null ? null : selected;
}

/** What an empty list says: why Released or Free agents is empty while no position, club or name
 *  is set (a name of only spaces finds everyone, as `namedPlayers` trims it), else that none match. */
export function emptyWords({ availability, position, clubId }: PlayersFilters, name: string): string {
  const unfiltered = position === null && clubId === null && name.trim() === "";
  const why: Partial<Record<PlayersFilters["availability"], string>> = emptyListWords;
  return (unfiltered ? why[availability] : undefined) ?? noneMatchWords;
}
