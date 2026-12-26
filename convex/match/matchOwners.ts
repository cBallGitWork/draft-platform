// The team the match page names beside each man (#45, #561): the one his points are for. Once the
// gameweek has begun, that is the team whose lineup holds him, read against its squad at the
// deadline (lineups.ts), the lineups his points come from; so a man moved or released since names
// his old team: "Yes show the old team as for the current games he's on that team" (Craig, 31 Oct
// 2026). Before, it is the team that owns him now.

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { namedCodes } from "../lineup/lineup";
import { lineupsInGameweek, type HeldLineup } from "../lineup/lineups";
import { teamsOf } from "../shared/leagueAccess";
import type { PlayerId } from "../football/clubs/players";
import { ownerOf } from "../squads/squadPlace";


/** The league's teams and their lineups in a begun gameweek, read once for the page: the owners
 *  named here and the points its scorer works out from the same lineups (#770). */
export interface DeadlineLineups {
  gameweek: number;
  teams: Doc<"teams">[];
  lineups: ReadonlyMap<Id<"teams">, HeldLineup>;
}

/** Every team's lineup in the begun `gameweek`. */
export async function deadlineLineupsOf(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<DeadlineLineups> {
  const teams = await teamsOf(ctx, leagueId);
  return { gameweek, teams, lineups: await lineupsInGameweek(ctx, leagueId, teams.map((team) => team._id), gameweek) };
}

/** Each of `playerIds` some team holds, by that team: in its lineup in the begun gameweek
 *  `deadlineLineups` holds, or now while it is null. */
export async function matchOwnersOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  deadlineLineups: DeadlineLineups | null,
  playerIds: readonly PlayerId[],
): Promise<Map<PlayerId, Doc<"teams">>> {
  return deadlineLineups === null ? ownersNowOf(ctx, leagueId, playerIds) : deadlineOwnersOf(deadlineLineups, playerIds);
}

async function ownersNowOf(ctx: QueryCtx, leagueId: Id<"leagues">, playerIds: readonly PlayerId[]): Promise<Map<PlayerId, Doc<"teams">>> {
  const owner = await ownerOf(ctx, leagueId);
  const owners = new Map<PlayerId, Doc<"teams">>();
  for (const playerId of playerIds) {
    const team = await owner(playerId);
    if (team !== null) owners.set(playerId, team);
  }
  return owners;
}

function deadlineOwnersOf({ teams, lineups }: DeadlineLineups, playerIds: readonly PlayerId[]): Map<PlayerId, Doc<"teams">> {
  const inThisMatch = new Set(playerIds);
  const owners = new Map<PlayerId, Doc<"teams">>();
  for (const team of teams) {
    for (const playerId of namedCodes(lineups.get(team._id)!)) {
      if (inThisMatch.has(playerId)) owners.set(playerId, team);
    }
  }
  return owners;
}
