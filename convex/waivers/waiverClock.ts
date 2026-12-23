import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { gameweekUnderWay } from "../gameweeks/gameweekEnd";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { begunNow, seasonRules, type SeasonRules } from "../rules/rulesHistory";
import { memberOf } from "../shared/leagueAccess";
import { heldWaiverClock, lockCandidates, type HeldWaiverClock } from "./runsAhead";

// What the waiver runs still to come are told by (#2008): Scouting's list, the pending claims and
// the player card each show the run that can first take a player, which moves with the clock. A
// query may not read the clock, and one taking the minute runs again, uncached, every minute for
// every open screen, so this takes only the hour and sends the times, and the screen judges them at
// its minute (runsAhead.ts's `firstRunsAt`). It runs again when the runs, a deadline or a match's
// score changes, as before.

/** The waiver runs' times for any minute of the hour starting at `hour`: the league's runs under
 *  the rules in force, as the run reads them (S03.11), its deadlines, which gameweeks that can be the latest begun in the hour
 *  are under way, and its bid orders. For anyone with a part in the league. */
export const clockOf = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldWaiverClock,
  handler: async (ctx, { leagueId, hour }): Promise<HeldWaiverClock> => {
    await memberOf(ctx, leagueId);
    return await waiverClockOf(ctx, leagueId, await seasonRules(ctx, leagueId), await leagueDeadlines(ctx, leagueId), hour);
  },
});

/** The league's bid orders, first first: the one in force before any gameweek has begun, and each
 *  different one from the gameweek whose deadline brings it in (S03.11). Pure. */
function ordersOf(season: SeasonRules, deadlines: LeagueDeadlines): HeldWaiverClock["orders"] {
  const begun = [null, ...[...deadlines.keys()].sort((one, other) => one - other)];
  return begun
    .map((since) => ({ since, order: season.sinceBegun(since).waivers.order }))
    .filter(({ order }, index, all) => index === 0 || order !== all[index - 1].order);
}

/** `clockOf`'s times for the hour starting at `hour`, with the league's `season` rules and
 *  `deadlines` read. */
export async function waiverClockOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, hour: number): Promise<HeldWaiverClock> {
  const { runs } = season.sinceBegun(await begunNow(ctx, leagueId)).waivers;
  const candidates = lockCandidates(deadlines, hour);
  const underWay = await Promise.all(candidates.map(async (gameweek) => ((await gameweekUnderWay(ctx, gameweek)) ? [gameweek] : [])));
  return { runs, gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })), underWay: underWay.flat(), orders: ordersOf(season, deadlines) };
}
