import type { FunctionArgs } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { keepScoutingPlayers } from "../../../convex/scouting/scoutingPlayers";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Period } from "../../../convex/scouting/periods";
import type { ListedRows, PlayersFilters, PlayersList, PlayersSort } from "../../../convex/scouting/playersList";
import { listOf, withFirstRuns } from "../../../convex/scouting/playersOrder";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import type { actingAs } from "./leagues.harness";
import { firstRunsOf } from "./screenReads.harness";

// Scouting's players list as the screen shows it (#1552): the server asked for the club, the stat
// and the period, and the filters and the sort worked on what it sends, and the runs that can first
// take the players on waivers added from the hour's waiver clock (#1467, #2008), as liveScouting.ts does.

/** All players, by name. */
export const ALL: PlayersFilters = { availability: "all", position: null, clubId: null };
export const BY_NAME: PlayersSort = { by: "name", descending: false };

type Reader = Awaited<ReturnType<typeof actingAs>>;

/** The list `as` reads in `leagueId`, filtered and sorted as the screen does. */
export async function playersListed(
  as: Reader,
  leagueId: Id<"leagues">,
  { filters = ALL, sort = BY_NAME, stat = null, period }: { filters?: PlayersFilters; sort?: PlayersSort; stat?: string | null; period?: Period },
): Promise<PlayersList> {
  const list = await serverList(as, { leagueId, clubId: filters.clubId, stat, period });
  const runs = await firstRunsOf(as, leagueId);
  return { ...list, players: withFirstRuns(listOf(list.players, filters, sort), runs), kept: undefined };
}

/** Copies every player's Scouting row from what the test holds: tests write players, positions and
 *  season totals straight to their tables, past the writers that keep those rows
 *  (scoutingPlayers.ts, #1559; scoutingPlayers.test.ts checks the writers). A page of PLAYERS_PAGE
 *  a transaction, as `rebuild` copies them, so a full-size pool stays inside Convex's own limits. */
export async function keepEveryScoutingPlayer(as: Pick<Reader, "run">): Promise<void> {
  const codes = await as.run(async (ctx) => (await ctx.db.query("players").collect()).map(({ playerId }) => playerId));
  for (let from = 0; from < codes.length; from += PLAYERS_PAGE) {
    await as.run((ctx) => keepScoutingPlayers(ctx, codes.slice(from, from + PLAYERS_PAGE)));
  }
}

/** The list as the server sends it to `as`, once every player's Scouting row is copied. */
export async function serverList(as: Reader, args: FunctionArgs<typeof api.scouting.playersList.list>): Promise<ListedRows> {
  await keepEveryScoutingPlayer(as);
  return as.query(api.scouting.playersList.list, args);
}
