import { internal } from "../_generated/api";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { checkEveryLeagueSoon } from "../leagues/leagueChecks";
import { followKickoffs } from "../scoring/patchKickoffs";
import { everyLeague } from "../shared/cappedRead";
import { gameweekFixtures } from "../football/matches/fixtures";
import { refuse } from "../shared/leagueAccess";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { MINUTE_MS } from "../shared/time";
import { DEFAULT_DEADLINE_RULE } from "./deadline";
import { recordPassedDeadlines } from "./deadlineRecorder";
import { heldKickoffs, keepGameweekKickoffs } from "./gameweekKickoffs";
import { firstKickoffs } from "./gameweekStarts";
import { leagueDeadlinesIn, scheduledMatches } from "./leagueDeadlines";
import { nextByDeadlines } from "./nextGameweek";
import { passedDeadlineOf } from "./passedDeadlines";
import { recordPassedDeadline } from "./recordPassedDeadline";
import { seasonGameweekCount } from "./seasonGameweeks";
import { isGameweek, noKickoffRefusal, noSuchGameweek } from "./usedGameweeks";

// Setting a gameweek's deadline by moving its kickoffs, for test mode's panel on staging (spec/20
// S20.26; #3081, #3082; admin/testMode.ts).

/** Why "Next deadline" can't move time on: every gameweek with a kickoff time has begun. */
export const noDeadlineToComeRefusal = "No deadline left. Every gameweek with a kick-off time has begun.";

/** Brings the next gameweek not yet begun, by the default 15-minute deadline, to its deadline now,
 *  so its lineups lock in every league at once (#3082): its kickoffs move as `setGameweekDeadline`
 *  moves them, for the whole site, as a real gameweek's do. A gameweek with no kickoff time is
 *  passed over. Returns the gameweek moved. */
export async function bringNextDeadline(ctx: MutationCtx, now: number): Promise<number> {
  const next = await nextToBegin(ctx, now);
  if (next === null) refuse(noDeadlineToComeRefusal);
  await setGameweekDeadline(ctx, next, now);
  return next;
}

/** Each gameweek with a kickoff time and its default 15-minute deadline, in order. */
export async function defaultDeadlines(ctx: QueryCtx): Promise<{ gameweek: number; deadline: number }[]> {
  return [...firstKickoffs(await heldKickoffs(ctx))]
    .map(([gameweek, kickoff]) => ({ gameweek, deadline: kickoff - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS }))
    .toSorted((one, other) => one.gameweek - other.gameweek);
}

/** The next gameweek not yet begun by the default deadline, or null with none left. */
export async function nextToBegin(ctx: QueryCtx, now: number): Promise<number | null> {
  return nextByDeadlines(await defaultDeadlines(ctx), ({ deadline }) => deadline, now)?.gameweek ?? null;
}

/** Sets gameweek `gameweek`'s deadline to `deadline`: the default 15-minute one, so the gameweek's
 *  first kickoff moves to 15 minutes after it, and each league's own deadline moves with it
 *  (Craig, 10 Dec 2026, on #3081). Every kickoff of the gameweek shifts by the same amount, so their
 *  order stays; a deadline already passed stays where it fell (S05.25), recorded first as every
 *  kickoff writer does (deadlineRecorder.ts, #150). */
export async function setGameweekDeadline(ctx: MutationCtx, gameweek: number, deadline: number): Promise<void> {
  const count = await seasonGameweekCount(ctx);
  if (!isGameweek(gameweek, count)) refuse(noSuchGameweek(gameweek, count));
  await refuseTestGameweeks(ctx, [gameweek]);
  const matches = (await gameweekFixtures(ctx, gameweek, "some would keep their kickoff")).flatMap(({ _id, kickoff }) =>
    kickoff === null ? [] : [{ _id, kickoff }],
  );
  if (matches.length === 0) refuse(noKickoffRefusal(gameweek, "when its first match kicks off"));
  await recordPassedDeadlines(ctx);
  const firstKickoff = Math.min(...matches.map(({ kickoff }) => kickoff));
  const shift = deadline + DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS - firstKickoff;
  for (const match of matches) await ctx.db.patch("fixtures", match._id, { kickoff: match.kickoff + shift });
  await afterKickoffsMoved(ctx, gameweek);
}

/** Records now as the gameweek's deadline in each league the move would put its deadline before the
 *  league was made: one seeded a moment ago, whose rule is longer than the default's. Left alone, it
 *  would sit the gameweek out as one made since it began does (table/playedFixtures.ts). One whose
 *  deadline had passed before the move is recorded already, and still sits it out. Called once the
 *  moved kickoffs are kept, as a league's deadline is read from those. */
async function beginInNewLeagues(ctx: MutationCtx, gameweek: number): Promise<void> {
  const now = Date.now();
  const matches = await scheduledMatches(ctx);
  for (const { _id: leagueId, _creationTime } of await everyLeague(ctx, "so some would sit the gameweek out")) {
    const own = (await leagueDeadlinesIn(ctx, leagueId, matches)).get(gameweek) ?? null;
    if (own === null || own >= _creationTime || (await passedDeadlineOf(ctx, leagueId, gameweek)) !== null) continue;
    await recordPassedDeadline(ctx, leagueId, gameweek, now, now);
    // The recorder passes over a deadline already recorded, so its lineups are asked for here.
    await ctx.scheduler.runAfter(0, internal.lineup.autoTeam.atDeadline, { leagueId, gameweek });
  }
}

/** What follows a move of the gameweek's kickoffs. */
export async function afterKickoffsMoved(ctx: MutationCtx, gameweek: number): Promise<void> {
  await keepGameweekKickoffs(ctx, [gameweek]);
  await beginInNewLeagues(ctx, gameweek);
  // A waiting patch follows its gameweek's first kickoff (patchKickoffs.ts, #901).
  await followKickoffs(ctx, Date.now());
  // Recorded again, so the deadline alarm is set for the new deadline, or it is recorded now where
  // it is already past.
  await recordPassedDeadlines(ctx);
  // Every league's waivers and offers are looked at again (#1998).
  await checkEveryLeagueSoon(ctx);
}
