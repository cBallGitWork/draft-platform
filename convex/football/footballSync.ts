import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { outcomeOf } from "../shared/errors";
import { CRON_TRIGGER, cronRunOff, withHeartbeat } from "../heartbeats/heartbeat";
import { readFpl } from "./fpl/fpl";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { footballSyncFields, syncTrigger } from "../schema";
import { latestRuns } from "../shared/syncRuns";
import { afterRunLogged } from "../admin/feedStatuses";
import { syncTable } from "./footballRows";
import { writeScores } from "./matchScores";

// Issue #21: the Premier League's gameweeks, copied in from FPL as its rounds (#3468), and each
// match's score (#49, matchScores.ts). The clubs, players and fixtures it wrote too until #3467 are Sportmonks' to
// write (sportmonks/sportmonksSync.ts; Craig, 22 Dec 2026): a deployment that doesn't read
// Sportmonks' Premier League keeps the rows FPL last wrote, as they stood, until the fresh start
// reloads them (S20.39). crons.ts runs it on a schedule; from the CLI:
// `npx convex run football/footballSync:run '{"trigger":"manual"}'`, then `football/footballSync:latest`.

/** What the log says, before the error, when a sync fails. */
export const SYNC_FAILED_LOG = "football sync failed";

export const run = internalAction({
  args: { trigger: syncTrigger },
  returns: v.null(),
  handler: async (ctx, { trigger }) => {
    if (cronRunOff(trigger)) return null;
    return withHeartbeat(trigger === CRON_TRIGGER ? "footballSync" : null, async () => {
      const ranAt = Date.now();
      const outcome: Infer<typeof footballSyncFields.outcome> = await outcomeOf(SYNC_FAILED_LOG, async () => {
        // It throws on a failed fetch or a changed payload, so only a whole list reaches `syncTable`.
        const football = await readFpl(ctx);
        return {
          ok: true as const,
          gameweeks: await syncTable(ctx, "rounds", internal.football.footballRows.upsertRounds, football.gameweeks, { competition: PREMIER_LEAGUE, ranAt }),
          ...(football.betweenSeasons && { betweenSeasons: true as const }),
          scores: await writeScores(ctx, { feed: "fpl", competition: PREMIER_LEAGUE, readAt: ranAt }, football.scores),
        };
      });
      await ctx.runMutation(internal.football.footballSync.record, { trigger, ranAt, outcome });
      // The held matches' kickoffs arm the live tick (#1999, stats/liveTicks.ts).
      if (trigger === CRON_TRIGGER) await ctx.runMutation(internal.stats.liveTicks.arrange, { feed: "liveStats", ranTick: false, busy: null });
      return null;
    });
  },
});

export const record = internalMutation({
  args: footballSyncFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("footballSyncs", row);
    await afterRunLogged(ctx, "football", row);
    return null;
  },
});

export const latest = latestRuns("footballSyncs", footballSyncFields);
