import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { earliestOf, latestOf, type LeagueDeadlines } from "../gameweeks/deadline";
import { gameweekUnderWay } from "../gameweeks/gameweekEnd";
import { gameweekStartsOf } from "../gameweeks/gameweekStarts";
import { leagueDeadlines, scheduledMatches } from "../gameweeks/leagueDeadlines";
import { begunNow, seasonRules, type SeasonRules } from "../rules/rulesHistory";
import { memberOf } from "../shared/leagueAccess";
import { waiverOrderRow } from "./orderSwitch";
import { heldWaiverClock, lockCandidates, nextRunAt, type HeldWaiverClock, type LockedRunTimes, type RunTimes } from "./runsAhead";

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

/** The clock's times League home sends too (runsAhead.ts's `LockedRunTimes`). */
export const runTimes = heldWaiverClock.pick("runs", "laterRuns", "gameweeks", "underWay", "ranAt", "delayedRun");

/** The league's waiver run times, those in force now and those a change brings in later (S03.11,
 *  S08.34), with its `season` rules and `deadlines` read. */
async function runTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<RunTimes> {
  const begun = await begunNow(ctx, leagueId);
  const { runs } = season.sinceBegun(begun).waivers;
  const laterRuns = changesOf(season, deadlines, "runs").flatMap(({ since, rule }) => (since !== null && since > (begun ?? 0) ? [{ since, runs: rule }] : []));
  return { runs, laterRuns, gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })) };
}

/** Those of `gameweeks` with a match not yet over. */
async function underWayAmong(ctx: QueryCtx, gameweeks: readonly number[]): Promise<number[]> {
  const underWay = await Promise.all(gameweeks.map((gameweek) => gameweekUnderWay(ctx, gameweek)));
  return gameweeks.filter((_, index) => underWay[index]);
}

/** The run times of the league's last run, made or skipped, and of one still failing; null for none. */
async function lastRunOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Pick<HeldWaiverClock, "ranAt" | "delayedRun">> {
  const held = await waiverOrderRow(ctx, leagueId);
  return { ranAt: held?.ranAt ?? null, delayedRun: held?.delayedRun ?? null };
}

/** `runTimesOf` with which gameweeks are under way and the last run, for League home, whose read takes
 *  no hour: of the latest begun and the one after it, which is the latest begun for the moment
 *  between its deadline and that being recorded, when the read runs again. A league made mid-season
 *  has none recorded until the next football sync, so one that has kicked off counts as begun too. */
export async function homeRunTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<LockedRunTimes> {
  const kickedOff = (await gameweekStartsOf(ctx, await scheduledMatches(ctx))).keys();
  const begun = latestOf([await begunNow(ctx, leagueId), ...kickedOff].filter((gameweek) => gameweek !== null));
  const next = earliestOf([...deadlines].flatMap(([gameweek, deadline]) => (deadline !== null && gameweek > (begun ?? 0) ? [gameweek] : [])));
  const candidates = [begun, next].filter((gameweek) => gameweek !== null);
  return { ...(await runTimesOf(ctx, leagueId, season, deadlines)), underWay: await underWayAmong(ctx, candidates), ...(await lastRunOf(ctx, leagueId)) };
}

/** The league's next waiver run from `now`, or null with no runs (`nextRunAt`): test mode's. */
export async function nextRunOf(ctx: QueryCtx, leagueId: Id<"leagues">, now: number): Promise<number | null> {
  return nextRunAt(await runTimesOf(ctx, leagueId, await seasonRules(ctx, leagueId), await leagueDeadlines(ctx, leagueId)), now);
}

/** `clockOf`'s times for the hour starting at `hour`, with the league's `season` rules and
 *  `deadlines` read. */
export async function waiverClockOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, hour: number): Promise<HeldWaiverClock> {
  const orders = changesOf(season, deadlines, "order").map(({ since, rule }) => ({ since, order: rule }));
  const underWay = await underWayAmong(ctx, lockCandidates(deadlines, hour));
  return { ...(await runTimesOf(ctx, leagueId, season, deadlines)), underWay, ...(await lastRunOf(ctx, leagueId)), orders };
}
