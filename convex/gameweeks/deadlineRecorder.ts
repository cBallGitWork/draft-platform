import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, type MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { setDeadlineAlarm } from "./deadlineAlarm";
import { emailIfFailed } from "../admin/feedFailureEmails";
import { leagueLabel, logFailure } from "../shared/errors";
import { everyLeague } from "../shared/cappedRead";
import { isLocked, nextDeadline, type ScheduledMatch } from "./deadline";
import { recordGameweekStarts } from "./gameweekStarts";
import { fixedDeadlinesOf, passedDeadlinesOf, seasonOfDeadlines } from "./passedDeadlines";
import { seasonStartYear } from "../shared/time";
import { seasonRules } from "../rules/rulesHistory";
import { leagueDeadlinesIn, scheduledMatches } from "./leagueDeadlines";
import { storeBegunFixtures } from "../table/playedFixtures";

// Records each league's passed deadlines (#150), so a postponement after one can't move it
// (deadline.ts). No kickoff moves without the deadlines it passed recorded first: the football
// sync is the only writer of kickoffs, and both of its mutations that can move one, upsertFixtures
// (each batch) and markDropped (for fixtures), call this first, in the same transaction. Until
// then, the deadline worked out from the kickoffs is the one that passed. A deadline already
// recorded is left as it is, so calling this again does no harm. With them, it stores each begun
// gameweek's head-to-head fixtures (playedFixtures.ts, #137), and first of all, for the whole site,
// each gameweek's first kickoff once passed (gameweekStarts.ts, #414): both as harmless to repeat.
//
// One league whose rules are broken never stops the feed for the others (spec/15, #896): a league
// whose deadlines or rules can't be read or applied (only a row written by hand can be: a
// commissioner's change is checked) is skipped, named in the log and emailed to the admin, and the
// other leagues' recording commits with the mutation. Craig took the cost: while it is skipped, its
// kickoffs can move with its passed deadlines unrecorded, which can reopen its gameweek. The email
// goes through the football feed's failure email, so the admin hears at most once a day however
// often the batches, pages and alarms skip it, and never past the day's email limit.
//
// Anything else that throws still fails closed: recording the gameweek starts, which is the whole
// site's, or reading the leagues. That fixtures mutation fails with it, so no kickoff moves; the
// sync is logged and its run filed as failed.
//
// Recording only on the six-hourly sync would leave a gameweek unbegun for hours after its deadline
// passed: unscored, its matchup "not begun". So each recording also sets one alarm,
// `recordDueDeadlines`, for the soonest deadline still to come in any league, and that alarm records
// again and sets the next. The deadline is worked out from the kickoffs held before the sync writes
// its batch, so a kickoff moved earlier in that batch is caught by the next recording: no later than
// the next sync, or at once if the alarm already set fires first. Lineups lock on the worked-out
// deadline either way (lineups.ts), so this decides only how soon scoring sees the gameweek begun.
// An alarm whose recording throws fails closed as the sync's does, in Convex's logs, and the next
// sync sets the alarm again.

/** What the log and the admin's email say after a skipped league's name, before why. */
export const LEAGUE_SKIPPED = "was skipped by the football feed, and the other leagues carried on, as its rules can't be read or applied";

/** Records each gameweek's first kickoff once passed, every league's deadlines that have passed
 *  and aren't yet recorded, and stores the fixtures of the gameweeks they began; returns how many
 *  deadlines it recorded. */
export async function recordPassedDeadlines(ctx: MutationCtx, now = Date.now()): Promise<number> {
  // Read once for every league: each gameweek's first and last kickoff (gameweekKickoffs.ts, #2009).
  const matches = await scheduledMatches(ctx);
  await recordGameweekStarts(ctx, matches, now);
  const leagues = await everyLeague(ctx, "so some would have their deadlines unrecorded");
  // Only leagues skipped last time hold a row, so none as a rule.
  const skippedBefore = new Map((await ctx.db.query("skippedLeagues").collect()).map((row) => [row.leagueId, row._id]));
  let recorded = 0;
  let soonestToCome: number | null = null;
  for (const league of leagues) {
    try {
      const step = await recordLeague(ctx, league, matches, now);
      recorded += step.recorded;
      const skipped = skippedBefore.get(league._id);
      if (skipped !== undefined) await ctx.db.delete("skippedLeagues", skipped);
      if (step.soonestToCome !== null) soonestToCome = Math.min(soonestToCome ?? step.soonestToCome, step.soonestToCome);
    } catch (error: unknown) {
      await skipBrokenLeague(ctx, league, error, now);
    }
  }
  await setDeadlineAlarm(ctx, soonestToCome);
  // A keeping of stars that failed is asked for again (deadlineStars.ts, #11); one this recording
  // just asked the auto team for waits for it (#2041).
  await ctx.scheduler.runAfter(0, internal.stars.deadlineStars.keepMissing, { recordedBefore: now });
  return recorded;
}

/** Keeps each league's deadline for each of `gameweeks` as it stands now, the gameweeks the feed just
 *  stopped sending: "Keeps its last deadline" (Craig, 1 Nov 2026; spec/05, #202). Called before
 *  they are marked dropped (football/matches/footballRows.ts), so the matches still say where each deadline
 *  was. A deadline already kept, or already
 *  passed and recorded, stays; a gameweek with no deadline yet has none to keep. A broken league is
 *  skipped as `recordPassedDeadlines` skips it. Returns how many it kept. */
export async function keepDroppedDeadlines(ctx: MutationCtx, gameweeks: readonly number[]): Promise<number> {
  if (gameweeks.length === 0) return 0;
  const now = Date.now();
  const matches = await scheduledMatches(ctx);
  const leagues = await everyLeague(ctx, "so some would lose the deadlines of gameweeks the feed stopped sending");
  let kept = 0;
  for (const league of leagues) {
    try {
      const deadlines = await leagueDeadlinesIn(ctx, league._id, matches);
      const fixed = await fixedDeadlinesOf(ctx, league._id);
      for (const gameweek of gameweeks) {
        const deadline = deadlines.get(gameweek) ?? null;
        if (deadline === null || fixed.has(gameweek)) continue;
        await ctx.db.insert("keptDeadlines", { leagueId: league._id, gameweek, deadline, keptAt: now });
        kept += 1;
      }
    } catch (error: unknown) {
      await skipBrokenLeague(ctx, league, error, now);
    }
  }
  return kept;
}

/** Lets go of each league's kept deadline for each of `gameweeks`, the gameweeks the feed sends again
 *  after it stopped: one sent again is no longer one it "stops sending" (S05.21), so its first kickoff
 *  decides once more (S05.20, #4426). A kept deadline already passed stays where it fell (S05.25).
 *  Returns how many it let go. */
export async function releaseKeptDeadlines(ctx: MutationCtx, gameweeks: readonly number[]): Promise<number> {
  if (gameweeks.length === 0) return 0;
  const now = Date.now();
  const leagues = await everyLeague(ctx, "so some would keep the old deadlines of gameweeks the feed sends again");
  let released = 0;
  for (const league of leagues) {
    for (const gameweek of gameweeks) {
      const kept = await ctx.db
        .query("keptDeadlines")
        .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", league._id).eq("gameweek", gameweek))
        .unique();
      if (kept === null || isLocked(kept.deadline, now)) continue;
      await ctx.db.delete("keptDeadlines", kept._id);
      released += 1;
    }
  }
  return released;
}

/** One league's step: its passed deadlines recorded and its begun gameweeks' fixtures stored, with
 *  how many it recorded and its soonest deadline still to come. Its deadlines and rules are read
 *  before its first write, so a league whose rules can't be read is left as it was; one whose rules
 *  break only the fixtures' draw still has the deadlines it passed recorded. */
async function recordLeague(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  matches: readonly ScheduledMatch[],
  now: number,
): Promise<{ recorded: number; soonestToCome: number | null }> {
  const passed = await passedDeadlinesOf(ctx, league._id);
  // Once the league has begun its season, a later season's deadline in a gameweek number it never
  // passed is not its own: never recorded, nor its lineups locked or letters sent by it (#4365).
  const season = seasonOfDeadlines(passed);
  const held = [...(await leagueDeadlinesIn(ctx, league._id, matches))];
  // Until then, a season whose last deadline fell before the league was made is one it never played,
  // as last season's for a league made between seasons, its matches held while next season's load
  // (#4732). One made mid-season still has the gameweeks it missed recorded.
  const over = season === null ? seasonsOverBefore(held, league._creationTime) : new Set<number>();
  const deadlines = new Map(
    held.filter(([, deadline]) => deadline === null || (season === null ? !over.has(seasonStartYear(deadline)) : seasonStartYear(deadline) === season)),
  );
  const rules = await seasonRules(ctx, league._id);
  let recorded = 0;
  for (const [gameweek, deadline] of deadlines) {
    if (deadline === null || !isLocked(deadline, now) || passed.has(gameweek)) continue;
    await ctx.db.insert("passedDeadlines", { leagueId: league._id, gameweek, deadline, recordedAt: now });
    // Its teams on the auto team have their lineups set (spec/09; #1207), then its teams' benches
    // kept with their stars, which pick an auto-sub's role (#11), and its deadline letters with how
    // each lineup locked (mail/deadlineLetter.ts): one job that, done, asks for the others, so both
    // always read the auto team's lineups (#2041), each in a transaction of its own, so a failure
    // there never holds a kickoff back.
    await ctx.scheduler.runAfter(0, internal.lineup.autoTeam.atDeadline, { leagueId: league._id, gameweek });
    recorded += 1;
  }
  // Once a gameweek has begun, its fixtures are stored, so nothing after can redraw them (#137).
  await storeBegunFixtures(ctx, league, rules, deadlines, now);
  return { recorded, soonestToCome: nextDeadline(deadlines, now)?.at ?? null };
}

/** The seasons, by the year each starts, whose last of `deadlines` fell before `made`. */
function seasonsOverBefore(deadlines: readonly (readonly [number, number | null])[], made: number): Set<number> {
  const last = new Map<number, number>();
  for (const [, deadline] of deadlines) {
    if (deadline === null) continue;
    const year = seasonStartYear(deadline);
    last.set(year, Math.max(last.get(year) ?? deadline, deadline));
  }
  return new Set([...last].filter(([, at]) => at < made).map(([year]) => year));
}

/** A league whose step threw: named in the log, kept for the feeds page, and emailed to the admin as
 *  the comment above says. */
async function skipBrokenLeague(ctx: MutationCtx, league: Doc<"leagues">, error: unknown, now: number): Promise<void> {
  const skipped = `${leagueLabel(league)} ${LEAGUE_SKIPPED}`;
  const reason = logFailure(skipped, error);
  const held = await ctx.db
    .query("skippedLeagues")
    .withIndex("by_leagueId", (q) => q.eq("leagueId", league._id))
    .unique();
  if (held === null) await ctx.db.insert("skippedLeagues", { leagueId: league._id, skippedAt: now });
  else await ctx.db.patch("skippedLeagues", held._id, { skippedAt: now });
  await emailIfFailed(ctx, "skippedLeague", { ranAt: now, outcome: { ok: false, error: `${skipped}: ${reason}` } });
}

/** The alarm `recordPassedDeadlines` sets for the soonest deadline to come: it records again, and
 *  that recording sets the next one. */
export const recordDueDeadlines = internalMutation({
  // `now` is passed only by an e2e test, to record as if it were then (../e2e/runJobNow.ts).
  args: { now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { now }) => {
    await recordPassedDeadlines(ctx, now);
    return null;
  },
});
