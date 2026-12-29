import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { seasonOfMatches } from "../football/matches/fixtures";
import { dropUnwrittenRecap } from "../home/recaps";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { unlockDeadlineLetters } from "../mail/deadlineLetter";
import { historyOf, inForce } from "../rules/rulesHistory";
import { everyLeague, takeAllOrThrow } from "../shared/cappedRead";
import { isLocked, leagueDeadline, type ScheduledMatch } from "./deadline";
import { firstKickoffs } from "./gameweekStarts";
import { scheduledMatches } from "./leagueDeadlines";

// The admin's move of a match taken back, by undoing it or moving the match on (matchMoves.ts,
// #4441): a move into a gameweek can pass its deadline at once (#1417), and once recorded a passed
// deadline wins over the kickoffs (deadline.ts), so the gameweek would stay locked, every save
// going to the one after it, though the match has gone. What passed only because the match was in
// it is taken back; what has passed by the gameweek's own matches stays where it fell (S05.25).

/** Takes back, in `gameweek`, the one a moved match has just left, what passed only because the
 *  match was in it: its first kickoff, recorded `since` the move, where none of its matches has now
 *  kicked off; and in each league a deadline recorded since the move that its own matches now put
 *  still to come, with its benches' stars, its stored fixtures, "locked" on its deadline letters and
 *  a recap still being written, so it opens again until its own deadline and is recorded again as that passes. */
export async function takeBackPassed(ctx: MutationCtx, gameweek: number, since: number, now: number): Promise<void> {
  const matches = await scheduledMatches(ctx);
  const firstKickoff = firstKickoffs(matches).get(gameweek);
  if (firstKickoff === undefined || firstKickoff > now) await takeBackStart(ctx, matches, gameweek, since);
  for (const league of await everyLeague(ctx, "so some would keep a gameweek locked by a move taken back")) {
    await takeBackDeadline(ctx, league, matches, gameweek, since, now);
  }
}

async function takeBackStart(ctx: MutationCtx, matches: readonly ScheduledMatch[], gameweek: number, since: number): Promise<void> {
  const season = seasonOfMatches(matches);
  if (season === null) return;
  const start = await ctx.db
    .query("gameweekStarts")
    .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", gameweek))
    .unique();
  if (start !== null && start.recordedAt >= since) await ctx.db.delete("gameweekStarts", start._id);
}

async function takeBackDeadline(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  matches: readonly ScheduledMatch[],
  gameweek: number,
  since: number,
  now: number,
): Promise<void> {
  const leagueId = league._id;
  const passed = await ctx.db
    .query("passedDeadlines")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  if (passed === null || passed.recordedAt < since) return;
  const rules = inForce(await historyOf(ctx, leagueId), gameweek)?.rules;
  // Its own deadline, as its matches now put it, the recorded one set aside.
  if (rules === undefined || isLocked(leagueDeadline(gameweek, matches, rules.deadline, null), now)) return;
  await ctx.db.delete("passedDeadlines", passed._id);
  const stars = await takeAllOrThrow(
    ctx.db.query("deadlineStars").withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek)),
    MOST_TEAMS,
    `More than ${MOST_TEAMS} teams' benches are kept for one gameweek of ${leagueId}, so some would keep stars from a deadline taken back`,
  );
  for (const { _id } of stars) await ctx.db.delete("deadlineStars", _id);
  const stored = await ctx.db
    .query("playedFixtures")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  if (stored !== null) await ctx.db.delete("playedFixtures", stored._id);
  await unlockDeadlineLetters(ctx, leagueId, gameweek);
  await dropUnwrittenRecap(ctx, leagueId, gameweek);
}
