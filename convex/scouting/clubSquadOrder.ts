// The order a club page's Squad tab lists the club's players (#1937; spec/18 `S18.8`; the approved
// picture): by group, GK, DEF, MID, AM, FWD, no position last; in a group by season points, most
// first, a man with none last; then by name. Pure, so the server's page and the preview's
// (src/premierLeague/preview.ts) sort alike.

import { SQUAD_GROUPS, type SquadGroup } from "../positions/positionTables";
import type { SquadPlayer } from "./clubSquad";

/** What the order reads of a player. */
type Listed = Pick<SquadPlayer, "group" | "seasonPoints" | "name">;

const GROUPS = Object.keys(SQUAD_GROUPS) as SquadGroup[];
const groupRank = (group: SquadGroup | null) => (group === null ? GROUPS.length : GROUPS.indexOf(group));

/** Compares two players in the Squad tab's order, for `toSorted`. */
export const bySquadOrder = (one: Listed, other: Listed) =>
  groupRank(one.group) - groupRank(other.group) ||
  Number(one.seasonPoints === null) - Number(other.seasonPoints === null) ||
  (other.seasonPoints ?? 0) - (one.seasonPoints ?? 0) ||
  one.name.localeCompare(other.name);
