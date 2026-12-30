// A gameweek's deadline (spec/05, The deadline; #9): one per gameweek, locking every team's whole
// lineup at once. When it falls is the league's rule (spec/03), so the rule is always an argument,
// never a constant: it is held as data with the league's other rules (#25, leagueRules.ts).
//
// Once passed, a deadline stays where it fell, even if the first match is then postponed (#85), and
// the matches no longer show where that was. So each read takes the deadline recorded for the
// gameweek. deadlineRecorder.ts records each league's passed deadlines (`passedDeadlines`, #150)
// before the football sync, the only writer of kickoffs, can move one, and `leagueDeadline` reads
// the record first: a gameweek with one stays begun, whatever then happens to its matches.

import type { Infer } from "convex/values";
import type { fixtureRecord } from "../schema";
import { MINUTE_MS } from "../shared/time";

export interface DeadlineRule {
  /** Whole minutes, 0 or more, before the gameweek's first kickoff. */
  minutesBeforeFirstKickoff: number;
}

/** Every new league's default: 15 minutes before the first kickoff (spec/03 S03.3, spec/05 S05.20;
 *  Craig, on #1196: "we dont use fpls time, its 15 minutes"). */
export const DEFAULT_DEADLINE_RULE: DeadlineRule = { minutesBeforeFirstKickoff: 15 };

/** The league's own deadline in a gameweek, or null while none is known. */
export type DeadlineOf = (gameweek: number) => number | null;

/** The league's own deadline for each gameweek, null where none is known (leagueDeadlines.ts). */
export type LeagueDeadlines = ReadonlyMap<number, number | null>;

/** All of a match a deadline reads. */
export type ScheduledMatch = Pick<Infer<typeof fixtureRecord>, "gameweek" | "kickoff">;

/**
 * When a gameweek locks under the rule, in epoch milliseconds: the rule's minutes before the
 * earliest kickoff of the matches in it now, so a match moved into or out of the gameweek moves its
 * deadline. Null while none of its matches has a kickoff time: there is no deadline yet. A deadline
 * already passed is the recorded one instead (`leagueDeadline`).
 */
function ruleDeadline(gameweek: number, matches: readonly ScheduledMatch[], rule: DeadlineRule): number | null {
  const minutes = rule.minutesBeforeFirstKickoff;
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new Error(`A deadline is a whole number of minutes, 0 or more, before the first kickoff, not ${minutes}`);
  }
  const kickoffs = matches.flatMap((match) =>
    match.gameweek === gameweek && match.kickoff !== null ? [match.kickoff] : [],
  );
  if (kickoffs.length === 0) return null;
  return Math.min(...kickoffs) - minutes * MINUTE_MS;
}

/** A gameweek's first kickoff, or null while none of its matches has a time. */
export const firstKickoffOf = (gameweek: number, matches: readonly ScheduledMatch[]) => ruleDeadline(gameweek, matches, { minutesBeforeFirstKickoff: 0 });

/**
 * The league's own deadline for a gameweek, under the rule in force in it: the one function that
 * decides when a gameweek begins, for every caller (#138, #139). A feed's never does (Craig,
 * 22 Oct 2026: "ours, we arent fpl so stop copying them"). `recorded`
 * is the league's passed deadline for the gameweek, null while none is: once there is one, it is
 * the deadline, whatever the matches now say.
 */
export function leagueDeadline(
  gameweek: number,
  matches: readonly ScheduledMatch[],
  rule: DeadlineRule,
  recorded: number | null,
): number | null {
  return recorded ?? ruleDeadline(gameweek, matches, rule);
}

/** Whether a lineup change made `now` is refused: at the deadline and after it, the gameweek is
 *  locked. A gameweek with no deadline yet has no kickoff to lock before. */
export function isLocked(deadline: number | null, now: number): boolean {
  return deadline !== null && now >= deadline;
}

/** The gameweeks the league has begun by `now`: those whose deadline has passed. Pure. */
export const begunBy = (deadlines: LeagueDeadlines, now: number) =>
  [...deadlines].flatMap(([gameweek, deadline]) => (isLocked(deadline, now) ? [gameweek] : []));

/** The highest of `values`, or null with none. Pure. */
export const latestOf = (values: readonly number[]) => (values.length === 0 ? null : Math.max(...values));

/** The lowest of `values`, or null with none. Pure. */
export const earliestOf = (values: readonly number[]) => (values.length === 0 ? null : Math.min(...values));

/** The latest gameweek the league has begun by `now`, or null before its first deadline. Pure. */
export function latestBegun(deadlines: LeagueDeadlines, now: number): number | null {
  return latestOf(begunBy(deadlines, now));
}

/** Whether a deadline of the league's passed after `from` and by `now`: once one has, a free agent
 *  picked up at `from` has been in the squad for a deadline (spec/08, the churn rule), and an
 *  offer made at `from` closes unanswered. Pure. */
export function deadlinePassedSince(deadlines: LeagueDeadlines, from: number, now: number): boolean {
  return [...deadlines.values()].some((deadline) => deadline !== null && deadline > from && deadline <= now);
}

/** The first deadline after `from`, with its gameweek, or null with none set: when an offer made
 *  then closes unanswered, and the waiver window's next deadline. Pure. */
export function nextDeadline(deadlines: LeagueDeadlines, from: number): { gameweek: number; at: number } | null {
  let next: { gameweek: number; at: number } | null = null;
  for (const [gameweek, at] of deadlines) if (at !== null && at > from && (next === null || at < next.at)) next = { gameweek, at };
  return next;
}
