import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import { logFailure } from "../shared/errors";
import { timedJobsOn, withHeartbeat } from "../heartbeats/heartbeat";
import { FEED_SCHEDULES } from "../shared/feedSchedule";
import { delayLivePoints, syncDue } from "./matchStatsSync";
import { delayCommentary } from "../football/matchCommentary";
import { readFplPayloads, type FplPayloads } from "../football/fpl/fpl";
import { syncTeamSheets } from "../football/matchTeamSheets";
import { recordSideMatches, type SideMatches } from "../admin/sideRuns";
import type { liveStatsTickFields } from "../schema";
import type { DueMatch } from "../shared/dueMatches";
import { chainedTick } from "./liveTicksChained";

// Issue #28: the live poller's tick, run every minute while a match is due and asleep between
// (#1999, stats/liveTicks.ts). It reads each live match as `matchStatsSync` does, and keeps its
// score and clock fresh (#49, football/matchScores.ts) and its commentary (#43,
// football/matchCommentary.ts); and in the hour before each kickoff it reads the match's team
// sheets alone (#45, football/matchTeamSheets.ts). One query asks for both. How a failed tick is
// caught up: ARCHITECTURE.md.

type Outcome = Infer<typeof liveStatsTickFields.outcome>;

export const tick = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!timedJobsOn()) return null;
    return chainedTick(ctx, "liveStats", () =>
      withHeartbeat("liveStatsTick", async () => {
        const ranAt = Date.now();
        let due: { live: DueMatch[]; sheets: DueMatch[]; liveScoresHeld: boolean };
        try {
          due = await ctx.runQuery(internal.stats.liveStats.due, { now: ranAt });
        } catch (error: unknown) {
          await recordFailedTick(ctx, ranAt, error);
          return null;
        }
        // FPL read at most once a tick, by whichever of the two reads needs it first.
        let read: Promise<FplPayloads> | undefined;
        const fpl = () => (read ??= readFplPayloads(ctx));
        await tickLive(ctx, ranAt, due.live, fpl);
        // The matchday is over: the screens work their scores out again (table/liveScores.ts).
        if (due.live.length === 0 && due.liveScoresHeld) {
          await ctx.runMutation(internal.table.liveScores.scoreEveryLeague, { gameweeks: [] });
        }
        // After the live matches and apart from them: it never throws, and is on its own feed's row.
        await syncTeamSheets(ctx, ranAt, due.sheets, fpl);
        return due.live.length > 0 || due.sheets.length > 0;
      }, FEED_SCHEDULES.liveStats.every),
    );
  },
});

/** A tick that couldn't ask which matches are due: its row, failed. The chain works out its next. */
async function recordFailedTick(ctx: ActionCtx, ranAt: number, error: unknown): Promise<void> {
  const outcome = { ok: false as const, error: logFailure("live stats tick failed", error) };
  await ctx.runMutation(internal.stats.liveStats.recordTick, { ranAt, outcome });
}

/** Each live match read, and the tick's row, then its side reads' rows (#522): its team stats and
 *  threshold steps, owed while a match is live; no read and no row while none is. A tick that
 *  read no match, whole or match by match, leaves those two without a row, so they show late
 *  beside its failure (#824), rather than emailing it three times. */
async function tickLive(ctx: ActionCtx, ranAt: number, live: DueMatch[], fpl: () => Promise<FplPayloads>): Promise<void> {
  if (live.length === 0) return;
  let outcome: Outcome;
  let sides: SideMatches | null = null;
  let anyMatchRead = false;
  try {
    const read = await syncDue(ctx, live, ranAt, "live", fpl);
    outcome = { ok: true, matches: read.matches, scores: read.scores };
    sides = read.sides;
    anyMatchRead = read.matches.some((match) => match.ok);
  } catch (error: unknown) {
    outcome = { ok: false, error: logFailure("live stats tick failed", error) };
    // A tick that read nothing read no commentary either: each live match's is delayed (#43).
    await delayCommentary(ctx, live.map(({ fixtureCode }) => fixtureCode), outcome.error, ranAt);
    // And no points: each live match's stay as last read, delayed (spec/10 `S10.12`).
    await delayLivePoints(ctx, live.map(({ fixtureCode }) => fixtureCode), ranAt);
  }
  await ctx.runMutation(internal.stats.liveStats.recordTick, { ranAt, outcome });
  if (sides !== null && anyMatchRead) await recordSideMatches(ctx, ranAt, sides, true);
  // Each league's live gameweek scored once for every screen, from what this tick wrote, its
  // commentary's delay included (#2007).
  const gameweeks = [...new Set(live.map(({ gameweek }) => gameweek))];
  await ctx.runMutation(internal.table.liveScores.scoreEveryLeague, { gameweeks });
}
