import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "../../_generated/server";
import { recordSideMatches, type SideMatchOutcome } from "../../admin/sideRuns";
import { syncTrigger, type matchStatsSyncFields, type matchSyncOutcome } from "../../schema";
import { CRON_TRIGGER, cronRunOff, withHeartbeat } from "../../heartbeats/heartbeat";
import { logFailure, outcomeOf } from "../../shared/errors";
import { FEED_SCHEDULES } from "./feedSchedule";
import { LIVE_TICK_FEEDS } from "../../stats/liveTicks";
import { delayLivePoints } from "../../stats/liveTicksChained";
import { lateRunFields, recordLateRun } from "../../stats/matchStats";
import { getData, sportmonksToken } from "./sportmonks";
import { liveFixturesUrl } from "./sportmonksUrls";
import { onPlayerStats, storeMatch } from "./sportmonksStoreMatch";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { competitionNamed, competitionsHeld } from "./sportmonksSync";

// Late stats from Sportmonks (#3457; spec/07, spec/20 "Timed jobs"), every 10 minutes (crons.ts):
// each competition that is on, its matches past full time and not locked (stats/matchStatsDue.ts),
// read as the live tick reads one, all in one call. So a match the live tick left unfinished at the
// end of its window is still finished, a correction before the lock still counts, one after it is
// recorded for the feeds page (`S07.2`), and a match played long ago is read and locked at once.
// Each run also starts a live tick chain that died (#1999, stats/liveTicks.ts). A competition's run
// is its own row, but one by the cron with nothing due writes none (#2002, the Convex quota). Where
// the deployment has no `SPORTMONKS_API_TOKEN` it does nothing.
// From the CLI: `npx convex run football/feed/sportmonksLateStats:run '{"trigger":"manual"}'`.

type Outcome = Infer<typeof matchStatsSyncFields.outcome>;
type MatchOutcome = Infer<typeof matchSyncOutcome>;

/** What the log says, before the error, when a competition's run fails whole. */
export const LATE_STATS_FAILED_LOG = "Sportmonks late stats failed";

export const run = internalAction({
  args: { trigger: syncTrigger },
  returns: v.null(),
  handler: async (ctx, { trigger }) => {
    const token = sportmonksToken();
    if (token === null || cronRunOff(trigger)) return null;
    const byCron = trigger === CRON_TRIGGER;
    return withHeartbeat(byCron ? "lateStats" : null, async () => {
      // First, so nothing the reads do can stop a dead chain starting again.
      if (byCron) {
        for (const feed of LIVE_TICK_FEEDS) await ctx.runMutation(internal.stats.liveTicks.arrange, { feed, ranTick: false, busy: null });
      }
      // One after another, each its own run row: one the plan refuses fails alone.
      for (const competition of await ctx.runQuery(internal.football.feed.sportmonksLateStats.competitionsOn, {})) {
        await readCompetition(ctx, token, competition, trigger);
      }
      return null;
    }, FEED_SCHEDULES.matchStats.every);
  },
});

/** The league ids of the competitions that are on. */
export const competitionsOn = internalQuery({
  args: {},
  returns: v.array(v.number()),
  handler: async (ctx) => (await competitionsHeld(ctx)).filter(({ on }) => on).map(({ competition }) => competition),
});

/** One competition's due matches read and written, and its run's row. The points of a match still
 *  counted live that couldn't be read stay as last read, marked delayed (spec/10 `S10.12`). */
async function readCompetition(ctx: ActionCtx, token: string, competition: number, trigger: Infer<typeof syncTrigger>): Promise<void> {
  const ranAt = Date.now();
  let codes: number[] = [];
  let unseenFrom: number | undefined;
  let unseenMoved = false;
  let teamStats: SideMatchOutcome[] = [];
  const outcome: Outcome = await outcomeOf(LATE_STATS_FAILED_LOG, async () => {
    const due = await ctx.runQuery(internal.stats.matchStatsDue.due, { now: ranAt, competition });
    ({ unseenFrom, unseenMoved } = due);
    codes = due.matches.map(({ fixtureCode }) => fixtureCode);
    const { teamStats: stored, ...read } = await readMatches(ctx, token, competition, codes, ranAt);
    teamStats = stored;
    return { ok: true as const, ...read };
  });
  if (trigger === CRON_TRIGGER && outcome.ok && codes.length === 0) {
    if (unseenFrom !== undefined && unseenMoved) await ctx.runMutation(internal.stats.matchStats.recordUnseenFrom, { competition, kickoff: unseenFrom });
    return;
  }
  const failed = outcome.ok ? outcome.matches.filter((match) => !match.ok).map(({ fixtureCode }) => fixtureCode) : codes;
  if (failed.length > 0) await delayLivePoints(ctx, failed, ranAt);
  await ctx.runMutation(internal.football.feed.sportmonksLateStats.record, { competition, trigger, ranAt, outcome, unseenFrom });
  // The matches' team stats are their own feed's row (#1426), which owes none between matches.
  await recordSideMatches(ctx, ranAt, { teamStats }, false);
}

/** The matches read in one call (`due` gives a run's worth, well inside one) and each written: one
 *  that fails fails alone, and one Sportmonks has not yet at full time, or calls abandoned or awarded,
 *  waits for a later run, only its score, lineups, events and team stats written. */
async function readMatches(ctx: ActionCtx, token: string, competition: number, codes: number[], readAt: number) {
  const matches: MatchOutcome[] = [];
  const waiting: number[] = [];
  const teamStats: SideMatchOutcome[] = [];
  if (codes.length === 0) return { matches, waiting, teamStats };
  const { data } = await getData<RawFixture[]>(liveFixturesUrl(codes), token);
  for (const fixtureCode of codes) {
    try {
      const { score, records, goalsShort, teamStats: teamStatsRead } = await storeMatch(ctx, competition, fixtureCode, data, readAt);
      if (teamStatsRead !== null) teamStats.push(teamStatsRead);
      if (records === null || score.state !== "fullTime") {
        waiting.push(fixtureCode);
        continue;
      }
      const written = await onPlayerStats(async () => {
        const read = records();
        const short = goalsShort();
        const upserted = await ctx.runMutation(internal.stats.matchStats.upsertMatch, { fixtureCode, competition, readAt, records: read, goalsShort: short !== null });
        // Stored, to lock when the dubious goals close, and till then the run's failure, so the admin
        // is emailed (#4446); so is one no read has given line-ups (#4580).
        const failure = short ?? (read.length === 0 ? noLineUps(fixtureCode) : null);
        if (failure !== null && upserted.state !== "locked") throw new Error(failure);
        return { players: read.length, ...upserted };
      });
      matches.push({ fixtureCode, ok: true, ...written });
    } catch (error: unknown) {
      matches.push({ fixtureCode, ok: false, error: logFailure(`match ${fixtureCode}'s late stats failed`, error) });
    }
  }
  return { matches, waiting, teamStats };
}

/** What a finished match's late stats fail with while no read of it has had line-ups. */
export const noLineUps = (fixtureCode: number): string => `${SPORTMONKS} sent no line-ups for match ${fixtureCode}`;

export const record = internalMutation({
  args: lateRunFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await recordLateRun(ctx, row, await competitionNamed(ctx, row.competition));
    return null;
  },
});
