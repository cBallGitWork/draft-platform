import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { earliestOf, latestOf, type LeagueDeadlines } from "../gameweeks/deadline";
import { endFixtures, gameweekEnd } from "../gameweeks/gameweekEnd";
import { latestKickedOff, leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { begunNow, seasonRules, type SeasonRules } from "../rules/rulesHistory";
import { timedJobsOn } from "../heartbeats/heartbeat";
import { memberOf } from "../shared/leagueAccess";
import { waiverOrderRow } from "./orderSwitch";
import { heldWaiverClock, lockCandidates, nextRunAt, type HeldWaiverClock, type LockedRunTimes, type RunTimes, type UnmadeRunTimes } from "../shared/runsAhead";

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

/** The clock's times League home sends too (runsAhead.ts's `RunTimes`). */
export const runTimes = heldWaiverClock.pick("runs", "laterRuns", "gameweeks");
/** What else it sends, by which the first run is judged. */
export const runState = heldWaiverClock.pick("underWay", "lastEnded", "ranAt", "earlierRuns", "timed");

/** The league's waiver run times, those in force now and those a change brings in later (S03.11,
 *  S08.34), with its `season` rules and `deadlines` read. */
async function runTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<RunTimes> {
  const begun = await begunNow(ctx, leagueId);
  const { runs } = season.sinceBegun(begun).waivers;
  const laterRuns = changesOf(season, deadlines, "runs").flatMap(({ since, rule }) => (since !== null && since > (begun ?? 0) ? [{ since, runs: rule }] : []));
  return { runs, laterRuns, gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })) };
}

/** Which of `gameweeks` have a match not yet over, and when the last to end did. */
async function endsAmong(ctx: QueryCtx, leagueId: Id<"leagues">, gameweeks: readonly number[]): Promise<Pick<HeldWaiverClock, "underWay" | "lastEnded">> {
  const fixtures = await endFixtures(ctx, leagueId);
  const ends = await Promise.all(gameweeks.map(async (gameweek) => ({ gameweek, ...(await gameweekEnd(ctx, fixtures, gameweek)) })));
  return {
    underWay: ends.filter(({ underWay }) => underWay).map(({ gameweek }) => gameweek),
    lastEnded: latestOf(ends.flatMap((end) => (end.underWay || end.endedAt === null ? [] : [end.endedAt]))),
  };
}

/** The run times in force before each moment since `ranAt` that a save or a deadline changed them,
 *  first first; none before the league's rules were saved. Pure. */
function earlierRunsOf(season: SeasonRules, deadlines: LeagueDeadlines, ranAt: number | null): HeldWaiverClock["earlierRuns"] {
  const since = ranAt ?? -Infinity;
  const changes = [...season.savedAt, ...deadlines.values()].filter((at): at is number => at !== null && at > since).sort((one, other) => one - other);
  const runsAt = (at: number) => (at < season.savedAt[0] ? [] : season.at(deadlines, at).waivers.runs);
  return changes.flatMap((until, index) => {
    const runs = runsAt(changes[index - 1] ?? since);
    return runs === runsAt(until) ? [] : [{ until, runs }];
  });
}

/** `runTimesOf` with the league's last run: what the job judges a run to make by (`unmadeRunAt`). */
export async function unmadeTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<UnmadeRunTimes> {
  const ranAt = (await waiverOrderRow(ctx, leagueId))?.ranAt ?? null;
  return { ...(await runTimesOf(ctx, leagueId, season, deadlines)), ranAt, earlierRuns: earlierRunsOf(season, deadlines, ranAt) };
}

/** `unmadeTimesOf` with which gameweeks are under way, for League home, whose read takes
 *  no hour: of the latest begun and the one after it, which is the latest begun for the moment
 *  between its deadline and that being recorded, when the read runs again. A league made mid-season
 *  has none recorded until the next football sync, so one that has kicked off counts as begun too. */
export async function homeRunTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines): Promise<LockedRunTimes> {
  const begun = latestOf([await begunNow(ctx, leagueId), await latestKickedOff(ctx)].filter((gameweek) => gameweek !== null));
  const next = earliestOf([...deadlines].flatMap(([gameweek, deadline]) => (deadline !== null && gameweek > (begun ?? 0) ? [gameweek] : [])));
  const candidates = [begun, next].filter((gameweek) => gameweek !== null);
  return { ...(await unmadeTimesOf(ctx, leagueId, season, deadlines)), ...(await endsAmong(ctx, leagueId, candidates)), timed: timedJobsOn() };
}

/** The league's next waiver run from `now`, or null with no runs (`nextRunAt`): test mode's. */
export async function nextRunOf(ctx: QueryCtx, leagueId: Id<"leagues">, now: number): Promise<number | null> {
  return nextRunAt(await runTimesOf(ctx, leagueId, await seasonRules(ctx, leagueId), await leagueDeadlines(ctx, leagueId)), now);
}

/** `clockOf`'s times for the hour starting at `hour`, with the league's `season` rules and
 *  `deadlines` read. */
export async function waiverClockOf(ctx: QueryCtx, leagueId: Id<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, hour: number): Promise<HeldWaiverClock> {
  const orders = changesOf(season, deadlines, "order").map(({ since, rule }) => ({ since, order: rule }));
  const ends = await endsAmong(ctx, leagueId, lockCandidates(deadlines, hour));
  return { ...(await unmadeTimesOf(ctx, leagueId, season, deadlines)), ...ends, timed: timedJobsOn(), orders };
}
