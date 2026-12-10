import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "./deadline";
import { seasonGameweekCount } from "./seasonGameweeks";
import { usedGameweeksOf } from "./usedGameweeks";

// When each gameweek a league plays starts, for Home's Calendar (spec/12, S12.24): the league's
// deadline for it, as a gameweek shows only as its deadline (Craig, 18 Nov 2026: "Deadlines only").

export type PlayedGameweekTimes = { gameweek: number; deadline: number | null };

/** Each gameweek the league plays, in order, with its deadline in `deadlines` (leagueDeadlines.ts);
 *  null where none is known. */
export async function playedGameweekTimes(ctx: QueryCtx, league: Doc<"leagues">, deadlines: LeagueDeadlines): Promise<PlayedGameweekTimes[]> {
  return usedGameweeksOf(league, await seasonGameweekCount(ctx)).map((gameweek) => ({ gameweek, deadline: deadlines.get(gameweek) ?? null }));
}
