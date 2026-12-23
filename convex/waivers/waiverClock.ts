import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { gameweekUnderWay } from "../gameweeks/gameweekEnd";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { begunNow, seasonRules, type SeasonRules } from "../rules/rulesHistory";
import { memberOf } from "../shared/leagueAccess";
import { heldWaiverClock, lockCandidates, nextRunAt, type HeldWaiverClock, type RunTimes } from "./runsAhead";

// What the waiver runs still to come are told by (#2008): Scouting's list, the pending claims and
// the player card each show the run that can first take a player, which moves with the clock. A
// query may not read the clock, and one taking the minute runs again, uncached, every minute for
// every open screen, so this takes only the hour and sends the times, and the screen judges them at
// its minute (runsAhead.ts's `firstRunsAt`). It runs again when the runs, a deadline or a match's
// score changes, as before.

/** The waiver runs' times for any minute of the hour starting at `hour`: the league's runs under
 *  the rules in force, as the run reads them, and those a change brings in later (S03.11), its
 *  deadlines, which gameweeks that can be the latest begun in the hour are under way, and its bid
 *  orders. For anyone with a part in the league. */
export const clockOf = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldWaiverClock,
  handler: async (ctx, { leagueId, hour }): Promise<HeldWaiverClock> => {
    await memberOf(ctx, leagueId);
    return await waiverClockOf(ctx, leagueId, await seasonRules(ctx, leagueId), await leagueDeadlines(ctx, leagueId), hour);
  },
});

/** The league's waiver rules of one kind (`part`: its bid order, say), first first: those in force
 *  before any gameweek has begun, and each changed one from the gameweek whose deadline brings it in
 *  (S03.11). Pure. */
function changesOf<Part extends "order" | "runs">(season: SeasonRules, deadlines: LeagueDeadlines, part: Part) {
  const begun = [null, ...[...deadlines.keys()].sort((one, other) => one - other)];
  return begun
    .map((since) => ({ since, rule: season.sinceBegun(since).waivers[part] }))
    .filter(({ rule }, index, all) => index === 0 || rule !== all[index - 1].rule);
}

/** The clock's run times alone (runsAhead.ts's `RunTimes`), which League home sends too. */
export const runTimes = heldWaiverClock.pick("runs", "laterRuns", "gameweeks");

/** The league's waiver run times, those in force now and those a change brings in later (S03.11,
 *  S08.34), with its `season` rules and `deadlines` read. */
export async function runTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<RunTimes> {
  const begun = await begunNow(ctx, leagueId);
  const { runs } = season.sinceBegun(begun).waivers;
  const laterRuns = changesOf(season, deadlines, "runs").flatMap(({ since, rule }) => (since !== null && since > (begun ?? 0) ? [{ since, runs: rule }] : []));
  return { runs, laterRuns, gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })) };
}

/** The league's next waiver run from `now`, or null with no runs (`nextRunAt`): test mode's. */
export async function nextRunOf(ctx: QueryCtx, leagueId: Id<"leagues">, now: number): Promise<number | null> {
  return nextRunAt(await runTimesOf(ctx, leagueId, await seasonRules(ctx, leagueId), await leagueDeadlines(ctx, leagueId)), now);
}

/** `clockOf`'s times for the hour starting at `hour`, with the league's `season` rules and
 *  `deadlines` read. */
export async function waiverClockOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, hour: number): Promise<HeldWaiverClock> {
  const orders = changesOf(season, deadlines, "order").map(({ since, rule }) => ({ since, order: rule }));
  const candidates = lockCandidates(deadlines, hour);
  const underWay = await Promise.all(candidates.map(async (gameweek) => ((await gameweekUnderWay(ctx, gameweek)) ? [gameweek] : [])));
  return { ...(await runTimesOf(ctx, leagueId, season, deadlines)), underWay: underWay.flat(), orders };
}
