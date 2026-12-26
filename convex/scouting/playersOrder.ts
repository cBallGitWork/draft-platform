// Which of Scouting's players the filters keep, and in what order (#373): the list's rule, apart
// from playersList.ts so the preview and the tests share it without the server's imports.

import { SHOTS_ON_TARGET } from "../scoring/statKeys";
import { EVENT_STATS, MINUTES_STAT } from "../stats/matchRecords";
import type { Stats } from "../stats/statTotals";
import type { WithFirstRun } from "../waivers/onWaivers";
import type { FirstRunOf } from "../waivers/runsAhead";
import type { HeldByFilter, ListedPlayer, ListedRow, ListFigure, PlayersFilters, PlayersSort } from "./playersList";

/** The figures every row of the list shows as season totals (the approved picture: Mins, G, A and
 *  SOT), by the stat each is kept under. Shots on target are Sportmonks' SHOTS_ON_TARGET, kept
 *  under Opta's name (sportmonksStats.ts). */
export const LIST_FIGURES = {
  minutes: MINUTES_STAT,
  goals: EVENT_STATS.goals,
  assists: EVENT_STATS.assists,
  shotsOnTarget: SHOTS_ON_TARGET,
} as const satisfies Record<ListFigure, string>;

/** His list figures from his season totals: 0 for each he hasn't, all 0 if he hasn't played. */
export function listFigures(totals: Stats | undefined): ListedPlayer["figures"] {
  const of = (stat: string) => totals?.[stat] ?? 0;
  return {
    minutes: of(LIST_FIGURES.minutes),
    goals: of(LIST_FIGURES.goals),
    assists: of(LIST_FIGURES.assists),
    shotsOnTarget: of(LIST_FIGURES.shotsOnTarget),
  };
}

/** The list figures of a player who hasn't played. */
export const NO_FIGURES = listFigures(undefined);

/** A row as the server sends it or as the screens show it: the order reads only whether he is on
 *  waivers. */
type OrderedRow = Omit<ListedRow, "onWaivers"> & { onWaivers: object | null };

/** The players the filters keep, in the sort's order. */
export function listOf<Row extends OrderedRow>(players: readonly Row[], filters: PlayersFilters, sort: PlayersSort): Row[] {
  const kept = players.filter(
    (player) =>
      keptByHolder(filters.availability, player) &&
      (filters.position === null || player.positions.includes(filters.position)) &&
      (filters.clubId === null || player.club.clubId === filters.clubId),
  );
  return sortedPlayers(kept, sort);
}

/** Whether the who-holds-him filter keeps the player: a free agent is on no team and not on
 *  waivers (spec/08). One with no position is hidden from the free agents and those on waivers
 *  (`S08.36`). */
function keptByHolder(chosen: HeldByFilter, { ownerTeamName, onWaivers, positioned }: Pick<OrderedRow, "ownerTeamName" | "onWaivers" | "positioned">): boolean {
  switch (chosen) {
    case "all":
      return true;
    case "freeAgents":
      return positioned && ownerTeamName === null && onWaivers === null;
    case "onWaivers":
      return positioned && onWaivers !== null;
    case "owned":
      return ownerTeamName !== null;
  }
}

type Named = Pick<OrderedRow, "name" | "playerId">;
/** Two players by name, then id, so two of one name never swap between reads: every players
 *  list's tie-break, the draft room's too. */
export const byName = (one: Named, other: Named) => one.name.localeCompare(other.name) || one.playerId - other.playerId;

/** The players in the sort's order. A null figure sorts last whichever way, and ties fall back to
 *  the name, so the order never shifts between reads. */
function sortedPlayers<Row extends OrderedRow>(players: readonly Row[], { by, descending }: PlayersSort): Row[] {
  const direction = descending ? -1 : 1;
  const compare = (one: Row, other: Row): number => {
    switch (by) {
      case "name":
        return direction * byName(one, other);
      case "club":
        return direction * one.club.shortName.localeCompare(other.club.shortName) || byName(one, other);
      case "points":
        return compareFigures(one.points, other.points, direction) || byName(one, other);
      case "stat":
        return compareFigures(one.stat, other.stat, direction) || byName(one, other);
      default:
        return compareFigures(one.figures[by], other.figures[by], direction) || byName(one, other);
    }
  };
  return [...players].sort(compare);
}

/** The list's rows, Compare's or the shortlist's, as the screens show them: each on waivers with the run that can
 *  first take him, worked out from his `claimableFrom` by `firstRunOf` (../waivers/runsAhead.ts's `firstRunsAt`,
 *  #1467, #2008), or null while the runs' times load. */
export function withFirstRuns<Row extends Pick<ListedRow, "onWaivers">>(rows: readonly Row[], firstRunOf: FirstRunOf | undefined): WithFirstRun<Row>[] {
  return rows.map((row) => ({ ...row, onWaivers: row.onWaivers === null ? null : { firstRun: firstRunOf?.(row.onWaivers.claimableFrom) ?? null } }));
}

/** Two figures in `direction`, a null one after any number whichever way. */
export function compareFigures(one: number | null, other: number | null, direction: number): number {
  if (one === null || other === null) return (one === null ? 1 : 0) - (other === null ? 1 : 0);
  return direction * (one - other);
}

/** A player's season total of the shown stat, from his totals (undefined if he hasn't played this
 *  season, so 0), or null with no stat shown. */
export function shownStat(totals: Stats | undefined, stat: string | null): number | null {
  return stat === null ? null : (totals?.[stat] ?? 0);
}
