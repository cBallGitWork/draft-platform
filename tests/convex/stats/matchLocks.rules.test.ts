// Scheduled jobs that fall due at the same moment (#2140): a gameweek's matches all over at once
// have their locks due together, and nothing says which runs first. fast-check's scheduler picks the
// order, and whichever it is, every match locks and the gameweek goes final once, at the last lock,
// with the leagues asked once to store it (spec/05 `S05.54`: final once every match is locked).

import fc from "fast-check";
import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { holdMatch, T0 } from "../../support/convex/feeds.harness";
import { freshConvex, pendingJobs } from "../../support/convex/test.harness";
import { MODEL_RUNS } from "../../support/ruleRuns";

/** holdMatch's gameweek. */
const HELD_GAMEWEEK = 8;
const FULL_TIME = T0 + 2 * HOUR_MS;
/** Well past every lock's moment. */
const LOCKS_DUE = FULL_TIME + DAY_MS;

beforeEach(() => vi.useFakeTimers({ now: LOCKS_DUE }));

test("S05.54: a gameweek's locks falling due together, run in any order, lock every match and make the gameweek final once", async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.integer({ min: 2, max: 4 }), async (s, matchCount) => {
      const t = freshConvex();
      const codes = Array.from({ length: matchCount }, (_, at) => 1001 + at);
      for (const code of codes) {
        await holdMatch(t, code, T0, PREMIER_LEAGUE);
        await t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureCode: code, competition: PREMIER_LEAGUE, state: "complete", fullTimeAt: FULL_TIME, completeAt: FULL_TIME, lastReadAt: FULL_TIME }));
      }

      const lock = s.scheduleFunction((fixtureCode: number) => t.mutation(internal.stats.matchStats.lock, { fixtureCode }));
      const locks = Promise.all(codes.map((fixtureCode) => lock(fixtureCode)));
      await s.waitAll();
      await locks;

      const { states, finals } = await t.run(async (ctx) => ({
        states: (await ctx.db.query("matchStatsStatus").collect()).map(({ state }) => state),
        finals: (await ctx.db.query("gameweekStarts").collect()).filter(({ finalAt }) => finalAt !== undefined).map(({ gameweek }) => gameweek),
      }));
      expect(states).toEqual(codes.map(() => "locked"));
      expect(finals).toEqual([HELD_GAMEWEEK]);
      expect(await pendingJobs(t, internal.table.finalScores.storeEveryLeague)).toHaveLength(1);
    }),
    MODEL_RUNS, // each run builds a server of its own, about half a megabyte kept: 10,000 of them ran the night out of memory
  );
});
