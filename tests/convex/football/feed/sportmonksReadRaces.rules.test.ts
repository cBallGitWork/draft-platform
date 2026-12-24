// Races between the feeds that read a match in one step and write it in another (#2140): the live
// tick and late stats both read Sportmonks, then write what they read. Read at different moments,
// the slower read can come back last. fast-check's scheduler picks which read comes back first, so
// either write lands first, and the stored match is the newer read's whichever order wins (spec/10
// `S10.12`: a slow read never undoes a newer one).

import fc from "fast-check";
import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { HULL_SCORER, LEAGUE_KICKOFF } from "../../../support/convex/gameweekScores.harness";
import { fullTimeRead, stubSportmonks, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, readLeague } from "../../../support/convex/sportmonksLeague.harness";
import { elapse } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";
import { RULE_RUNS } from "../../../support/ruleRuns";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
/** The late-stats run after the tick, still inside the tick's window. */
const LATE_RUN = FULL_TIME + 10 * MINUTE_MS;

/** Hull's scorer given `goals` where the recording has two. */
const scorerWith = (goals: number) => (raw: RawFixture) =>
  void (raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find((detail) => detail.type_id === 52)!.data!.value = goals);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
});

test("S10.12: the live tick and late stats read a match at full time, and whichever write lands last, the newer read is what's stored", { timeout: 60_000 }, async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }), async (s, tickGoals, lateGoals) => {
      const { t } = await readLeague();
      // Each read answered in the order its feed asked, and held until the scheduler lets it go.
      const answers = [tickGoals, lateGoals].map((goals) => asHullEverton(fullTimeRead(scorerWith(goals))));
      let asked = 0;
      const askedFor = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
      stubSportmonks((_url) => {
        const read = answers[asked];
        askedFor[asked++].resolve();
        return s.schedule(Promise.resolve(Response.json(read)), asked === 1 ? "tick's read" : "late stats' read");
      });

      vi.setSystemTime(FULL_TIME);
      const tick = t.action(internal.football.feed.sportmonksLive.tick, {});
      await askedFor[0].promise;
      vi.setSystemTime(LATE_RUN);
      const late = t.action(internal.football.feed.sportmonksLateStats.run, { trigger: "cron" });
      await askedFor[1].promise;
      await s.waitAll();
      await Promise.all([tick, late]);
      await elapse(t, 0);

      const { goals, lastReadAt } = await t.run(async (ctx) => ({
        goals: (await ctx.db.query("playerMatchStats").collect()).find(({ playerCode }) => playerCode === HULL_SCORER)?.stats.goals_scored,
        lastReadAt: (await ctx.db.query("matchStatsStatus").unique())?.lastReadAt,
      }));
      expect({ goals, lastReadAt }).toEqual({ goals: lateGoals, lastReadAt: LATE_RUN });
    }),
    RULE_RUNS,
  );
});
