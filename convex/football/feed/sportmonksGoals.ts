// A Sportmonks match's goals in the order the score went, and its winning goal (#1415, spec/07
// `S07.11`): read off each goal's own result, and at full time checked against the final score, a
// goals that don't add up said rather than thrown (#4446, #4580). Pure; sportmonksPlayerStats.ts gives the men their stats from them.

import { GOAL_TYPES, sentGoal } from "./sportmonksEventStats";
import { byEventMinute } from "./sportmonksMatch";
import type { SportmonksMatchRead } from "./sportmonksPlayerStats";
import { SPORTMONKS } from "./sportmonksRaw";

/** One goal: its event, the side that scored it, its scorer, whether it was an own goal, and its minute. */
export interface Goal {
  eventId: number;
  side: "home" | "away";
  playerId: number | null;
  ownGoal: boolean;
  minute: number | null;
}

/** A goal Sportmonks sent without the score it made, as it does for a minute while VAR checks one
 *  (Mason-Clark's for Coventry v Chelsea, 27 Dec 2026): the next reads bring it. */
export class GoalWithoutScore extends Error {}

/** The match's goals in the order the score went, each side's read off its `result` ("2-1", home
 *  first), so an own goal counts for the side it went to whichever team Sportmonks files it under.
 *  At full time it also says why they don't add up to the final score, null where they do (#4446).
 *  During play a goal with no result, or a result that isn't one goal on from the last, throws rather
 *  than give anyone the wrong result. At full time a result further on is a goal missing, and a goal
 *  whose side that leaves untold is left out; so is a goal with no result, one that isn't one goal on
 *  (a second 1-0) and one past the final score, the goals then not adding up either (#4580). Of two
 *  goals where the later one's score (by minute, then extra minute) repeats or goes back on the earlier's, the earlier was struck
 *  off, so it is the one left out (#4756). */
export function goalsRead(match: Pick<SportmonksMatchRead, "score" | "events">): { goals: Goal[]; short: string | null } {
  const { fixtureCode, state, homeGoals, awayGoals } = match.score;
  const fullTime = state === "fullTime";
  const scored = match.events.filter((event) => GOAL_TYPES.has(event.typeId));
  let unfit = false;
  /** A goal that doesn't fit the score: thrown during play, left out at full time. */
  const misfit = (message: string, Failure: new (message: string) => Error = Error) => {
    if (!fullTime) throw new Failure(message);
    unfit = true;
  };
  const parsed = scored.flatMap((event) => {
    const found = /^(\d+)-(\d+)$/.exec(event.result ?? "");
    if (found === null) {
      misfit(`${SPORTMONKS} sent goal ${event.id} in match ${fixtureCode} with result ${JSON.stringify(event.result)}`, event.result === null ? GoalWithoutScore : Error);
      return [];
    }
    return [{ event, home: Number(found[1]), away: Number(found[2]) }];
  });
  // Only a struck-off goal has its score repeated or gone back on later, by minute and then extra
  // minute, so 90+1 is before 90+6 (#4756, #4839).
  const struckOff = (earlier: (typeof parsed)[number]) =>
    fullTime &&
    parsed.some((later) => {
      const goesOn = later.home >= earlier.home && later.away >= earlier.away && later.home + later.away > earlier.home + earlier.away;
      return earlier.event.minute !== null && later.event.minute !== null && byEventMinute(earlier.event, later.event) < 0 && !goesOn;
    });
  const standing = parsed.filter((goal) => {
    if (!struckOff(goal)) return true;
    misfit(`${SPORTMONKS} sent goal ${goal.event.id} in match ${fixtureCode} as ${goal.event.result}, a later goal repeating or going back on it`);
    return false;
  });
  // By the score itself: two goals in one minute can come in either order.
  standing.sort((a, b) => a.home + a.away - (b.home + b.away));
  const goals: Goal[] = [];
  let [home, away] = [0, 0];
  let missed = false;
  for (const { event, home: nextHome, away: nextAway } of standing) {
    const [byHome, byAway] = [nextHome - home, nextAway - away];
    const jumped = fullTime && byHome >= 0 && byAway >= 0 && byHome + byAway > 1;
    const on = (by: number) => by === 1 || (jumped && by > 1);
    const side = on(byHome) && byAway === 0 ? "home" : on(byAway) && byHome === 0 ? "away" : null;
    const past = fullTime && (nextHome > homeGoals! || nextAway > awayGoals!);
    if (past || (side === null && !jumped)) {
      misfit(`${SPORTMONKS} sent goal ${event.id} in match ${fixtureCode} as ${event.result} after ${home}-${away}`);
      continue;
    }
    if (side !== null) goals.push({ ...sentGoal(event), side, minute: event.minute });
    missed ||= jumped;
    [home, away] = [nextHome, nextAway];
  }
  if (!fullTime) return { goals, short: null };
  const short = unfit || missed || home < homeGoals! || away < awayGoals!;
  return { goals, short: short ? `${SPORTMONKS} sent ${scored.length} goals for match ${fixtureCode}, its score ${homeGoals}-${awayGoals}` : null };
}

/** The match's goals in the order the score went (`goalsRead`). */
export const goalsOf = (match: Pick<SportmonksMatchRead, "score" | "events">): Goal[] => goalsRead(match).goals;

/** The winning goal: the one that put the winners in front for good, so in a 3-1 that went 1-0,
 *  2-0, 2-1, 3-1 it is the 1-0. Null for a draw, and for an own goal (spec/07 `S07.11`). */
export function winningGoal(goals: readonly Goal[], winner: "home" | "away"): Goal | null {
  let ahead: Goal | null = null;
  let [home, away] = [0, 0];
  for (const goal of goals) {
    const wasAhead = winner === "home" ? home > away : away > home;
    if (goal.side === "home") home += 1;
    else away += 1;
    const isAhead = winner === "home" ? home > away : away > home;
    if (isAhead && !wasAhead) ahead = goal;
  }
  return ahead === null || ahead.ownGoal ? null : ahead;
}
