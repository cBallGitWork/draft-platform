// Scouting's test league (#1694): Ann's team (or the managers a test names) in the test league,
// Arsenal and Chelsea, and the players a test holds, with each one's season totals as it says.

import type { Id } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { WEEK_MS } from "../../../convex/shared/time";
import { MINUTES_STAT, STARTS_STAT } from "../../../convex/stats/matchRecords";
import { RECORDED_SEASON } from "../recorded/season.payloads";
import { ARSENAL, CHELSEA, completeRecord, insertClubs, insertGameweekStarts, insertLockedStatus, insertPlayers, type HeldPlayer } from "./footballRows.harness";
import { ANN, type TestConvex, freshLeague } from "./leagues.harness";

/** A league with `managers`' teams, in that order, Arsenal and Chelsea, and `players` with the
 *  positions set for them; a classic league (spec/22) when `classic` says. */
export async function scoutingLeague(
  players: readonly HeldPlayer[],
  managers: readonly string[] = [ANN],
  classic?: boolean,
): Promise<{ t: TestConvex; leagueId: Id<"leagues">; teams: Id<"teams">[] }> {
  const { t, leagueId, teams } = await freshLeague({ managers: [...managers], classic });
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, players);
  });
  return { t, leagueId, teams };
}

/** The player's season totals as the football sync holds them, this season unless `season` says. */
export const holdSeasonTotals = (ctx: MutationCtx, playerCode: number, stats: Record<string, number>, season = RECORDED_SEASON) =>
  ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season, playerCode, stats });

/** The kickoff of the first gameweek `playGameweeks` holds. */
export const PLAYED_FROM = Date.parse("2026-08-15T14:00:00Z");

/** Gameweeks 1 to `last` played and read at full time, each with one match, its code the
 *  gameweek's, between the gameweek's `sides`, home and away; each man started and played 90
 *  minutes in the gameweeks `minutesIn` gives him. */
export const playGameweeks = (t: TestConvex, sides: Record<number, [number, number]>, last: number, minutesIn: Record<number, number[]>) =>
  t.run(async (ctx: MutationCtx) => {
    for (let gameweek = 1; gameweek <= last; gameweek++) {
      const [homeClubCode, awayClubCode] = sides[gameweek];
      await ctx.db.insert("fixtures", { code: gameweek, gameweek, homeClubCode, awayClubCode, kickoff: PLAYED_FROM + (gameweek - 1) * WEEK_MS });
      await insertLockedStatus(ctx, gameweek, PLAYED_FROM);
    }
    await insertGameweekStarts(ctx, PLAYED_FROM + (last - 1) * WEEK_MS);
    for (const [code, gameweeks] of Object.entries(minutesIn)) {
      for (const gameweek of gameweeks) await ctx.db.insert("playerMatchStats", completeRecord(Number(code), gameweek, { [MINUTES_STAT]: 90, [STARTS_STAT]: 1 }));
    }
  });
