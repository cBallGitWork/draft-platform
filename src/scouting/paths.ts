// Where Scouting opens to replace a man (spec/08 `S08.45`): his code and his position in the
// address's search, so the Squad tab's Replace him can link there.

import { positionRank, type LeaguePosition } from "../../convex/positions/positionTables";
import { SCOUTING_PATH } from "../frame/menu";
import { textOf, wholeNumber } from "../shared/search";

/** The address's search: the manager's own man being replaced, and the position the list opens on;
 *  or the scout's report that opens, by when it was written, from its letter (#4137). */
export type ReplacingSearch = { replacing?: number; position?: LeaguePosition; report?: number };

/** A link's `to` and `search` for Scouting open on the team's scout's report written at `writtenAt`. */
export const reportLink = (writtenAt: number) => ({ to: SCOUTING_PATH, search: { report: writtenAt } satisfies ReplacingSearch });

/** A link's `to` and `search` for Scouting open on `position`, with the player who goes named. */
export const replaceLink = (playerCode: number, position: LeaguePosition | undefined) => ({
  to: SCOUTING_PATH,
  search: { replacing: playerCode, ...(position === undefined ? {} : { position }) } satisfies ReplacingSearch,
});

/** The search as the address holds it, anything else dropped: a whole number, and a position a league shows. */
export function replacingSearchOf(search: Record<string, unknown>): ReplacingSearch {
  const position = textOf(search.position) as LeaguePosition | undefined;
  return {
    replacing: wholeNumber(search.replacing),
    position: position !== undefined && positionRank(position) >= 0 ? position : undefined,
    report: wholeNumber(search.report),
  };
}
