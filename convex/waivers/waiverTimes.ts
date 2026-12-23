import type { Id } from "../_generated/dataModel";
import { nextDeadline, type LeagueDeadlines } from "../gameweeks/deadline";
import { NEVER_DUE } from "../leagues/leagueChecks";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { rulesInForceAt, type RulesRow } from "../rules/rulesHistory";
import { londonOffset } from "../shared/moments";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../shared/time";

// When a league's waivers run (#1198; spec/03, spec/08): on each of its runs' weekdays at the hour
// and minute in UK time, whatever the clocks, Wednesday and Thursday at 18:00 by default
// (../rules/firstRules.ts). Pure: no I/O.

type WaiverRun = LeagueRules["waivers"]["runs"][number];

/** How often the cron looks for a league whose run time has come: Claude's choice, so a run is at
 *  most this late. */
export const WAIVER_CHECK_EVERY = { minutes: 5 } as const;
export const CHECK_MS = WAIVER_CHECK_EVERY.minutes * MINUTE_MS;

/** A league that has never run waivers runs one only if its time came within this of now. */
export const FIRST_RUN_WITHIN_MS = 2 * CHECK_MS;

/** The weekdays in Date's own order, Sunday first. */
export const DATE_DAYS: readonly WaiverRun["day"][] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** The moment it is `hour`:`minute` in the UK on the UK day whose midnight, read as UTC, is `day`. */
export function ukMoment(day: number, hour: number, minute: number): number {
  const wall = day + hour * HOUR_MS + minute * MINUTE_MS;
  const first = wall - londonOffset(wall);
  return wall - londonOffset(first);
}

/** The UK day `at` falls in, as that day's midnight read as UTC: the `day` ukMoment takes. */
export const ukDayOf = (at: number) => Math.floor((at + londonOffset(at)) / DAY_MS) * DAY_MS;

/** The moment a UK month starts, `month` 1 for January; 13 is the next year's January. */
export const ukMonthStart = (year: number, month: number) => ukMoment(Date.UTC(year, month - 1, 1), 0, 0);

/** Each of the league's run times on the UK day `moment` falls in and the 7 days back from it
 *  (`way` -1) or on (`way` 1): every weekday's latest before it, or first after, is among them. */
function* runsAround(runs: readonly WaiverRun[], moment: number, way: -1 | 1): Generator<number> {
  const today = ukDayOf(moment);
  for (let step = 0; step <= WEEK_MS / DAY_MS; step += 1) {
    const day = today + way * step * DAY_MS;
    const weekday = DATE_DAYS[new Date(day).getUTCDay()];
    for (const run of runs) if (run.day === weekday) yield ukMoment(day, run.hour, run.minute);
  }
}

/** The latest of the league's waiver runs at or before `now`, or null with no runs. */
export function latestRunAt(runs: readonly WaiverRun[], now: number): number | null {
  let latest: number | null = null;
  for (const at of runsAround(runs, now, -1)) if (at <= now && (latest === null || at > latest)) latest = at;
  return latest;
}

/** Whether `at` was one of the league's run times when it came, under the rules in force then
 *  (`rulesInForceAt`): a run time the commissioner adds or moves to once it has gone never runs, as
 *  runs only happen at times managers were shown (Craig, 11 Nov 2026, #1468; spec/08), and one
 *  saved mid-gameweek runs only from the next deadline (S03.11; Craig, 19 Nov 2026, on #2706). */
export function wasRunTime(history: readonly RulesRow[], leagueId: Id<"leagues">, deadlines: LeagueDeadlines, at: number): boolean {
  const first = history[0];
  return first !== undefined && first._creationTime <= at && latestRunAt(rulesInForceAt(history, leagueId, deadlines, at).waivers.runs, at) === at;
}

/** The first of the league's waiver runs at or after `from`, or null with no runs: for a player a
 *  run may take from `from` on, the run that can first take him (Craig, 6 Nov 2026, on #1200: "Show
 *  the run's day and time"). */
export function firstRunFrom(runs: readonly WaiverRun[], from: number): number | null {
  let first: number | null = null;
  for (const at of runsAround(runs, from, 1)) if (at >= from && (first === null || at < first)) first = at;
  return first;
}

/** When a league with nothing waiting is next worth the waiver cron's look at `now` (#1998): its
 *  next run time under the rules in force, or its next deadline, when its window shuts and its free
 *  agents go back on waivers, whichever comes first; `NEVER_DUE` with neither. A rules save or a
 *  moved kickoff wakes the league sooner (../leagues/leagueChecks.ts). */
export function nextWaiverCheck(runs: readonly WaiverRun[], deadlines: LeagueDeadlines, now: number): number {
  const times = [firstRunFrom(runs, now + 1), nextDeadline(deadlines, now)?.at ?? null].filter((at): at is number => at !== null);
  return times.length === 0 ? NEVER_DUE : Math.min(...times);
}
