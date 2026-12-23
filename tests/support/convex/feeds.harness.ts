// The feeds page's tests' shared setup: each feed's run rows written as its sync or tick records
// them, and the page's report read as the admin at a given time.

import { api } from "../../../convex/_generated/api";
import type { FeedsReport } from "../../../convex/admin/feeds";
import { feedsReportAt } from "../../../convex/admin/feedState";
import { keepFeedStatus } from "../../../convex/admin/feedStatuses";
import { FEED_RUN_TABLES, type Feed } from "../../../convex/shared/feedSchedule";
import { asAdmin } from "./positionsSync.harness";
import type { TestConvex } from "./test.harness";

export { asAdmin };

/** The time the tests' runs start from. */
export const T0 = Date.parse("2026-10-17T12:00:00Z");

/** A Sportmonks feed's runs are the seeded competition's that is on (#1414). */
const SCOTTISH_PREMIERSHIP = 501;

const NO_WRITES ={ received: 0, inserted: 0, updated: 0, marked: 0, unmarked: 0 };

/** What a run found: a success, the run failing whole, or (a sync or tick reading matches) one
 *  of its matches failing. */
export type Ran = "ok" | { error: string } | { matchError: string };

/** One run of `feed` started at `ranAt`, recorded as its sync or tick does. */
export function recordRun(t: TestConvex, feed: Feed, ranAt: number, ran: Ran = "ok") {
  const failed = typeof ran === "object" && "error" in ran ? { ok: false as const, error: ran.error } : null;
  const matches =
    typeof ran === "object" && "matchError" in ran ? [{ fixtureCode: 1, ok: false as const, error: ran.matchError }] : [];
  return t.run(async (ctx) => {
    if (feed === "football") {
      const ok = { ok: true as const, clubs: NO_WRITES, players: NO_WRITES, fixtures: NO_WRITES, gameweeks: NO_WRITES };
      await ctx.db.insert("footballSyncs", { trigger: "cron", ranAt, outcome: failed ?? ok });
    } else if (feed === "positions") {
      const ok = {
        ok: true as const,
        matchesRead: 0,
        matchesLeft: 0,
        matchesRefused: [],
        startsAdded: 0,
        unmatchedPlayers: 0,
        labelsReceived: 0,
        labelsChanged: 0,
        unknownFormations: [],
        unknownLabels: [],
      };
      await ctx.db.insert("positionsSyncs", { trigger: "manual", ranAt, outcome: failed ?? ok });
    } else if (feed === "matchStats") {
      await ctx.db.insert("matchStatsSyncs", { competition: SCOTTISH_PREMIERSHIP, trigger: "manual", ranAt, outcome: failed ?? { ok: true, matches, waiting: [] } });
    } else if (feed === "sportmonks") {
      const ok = {
        ok: true as const,
        clubs: NO_WRITES,
        players: NO_WRITES,
        fixtures: NO_WRITES,
        rounds: NO_WRITES,
        scores: { received: 0, written: 0, problems: [] },
      };
      await ctx.db.insert("sportmonksSyncs", { competition: SCOTTISH_PREMIERSHIP, trigger: "cron", ranAt, outcome: failed ?? ok });
    } else if (feed === "sportmonksLive") {
      await ctx.db.insert("sportmonksLiveTicks", { competition: SCOTTISH_PREMIERSHIP, ranAt, outcome: failed ?? { ok: true, matches } });
    } else if (feed === "sportmonksPositions") {
      const ok = { ok: true as const, matchesRead: 0, matchesLeft: 0, startsAdded: 0, labelsReceived: 0, labelsChanged: 0, unknownFormations: [], unknownLabels: [] };
      await ctx.db.insert("sportmonksPositionsSyncs", { competition: SCOTTISH_PREMIERSHIP, trigger: "cron", ranAt, outcome: failed ?? ok });
    } else if (feed === "liveStats") {
      await ctx.db.insert("liveStatsTicks", { ranAt, outcome: failed ?? { ok: true, matches } });
    } else {
      await ctx.db.insert(FEED_RUN_TABLES[feed], { ranAt, outcome: failed ?? { ok: true, matches } });
    }
    // As each run's record does, its feed's status row kept (#2500); no failure email is sent.
    const logged = await ctx.db.query(FEED_RUN_TABLES[feed]).order("desc").first();
    if (logged !== null) await keepFeedStatus(ctx, feed, logged);
  });
}

/** Each of `feed`'s run outcomes held, oldest first. */
export function outcomesOf(t: TestConvex, feed: Feed) {
  return t.run(async (ctx) => (await ctx.db.query(FEED_RUN_TABLES[feed]).collect()).map((row) => row.outcome));
}

/** The page's report as the admin sees it at `now`: the clock-free read judged against the
 *  minute's, as src/admin/liveAdmin.ts puts them together (#2500). */
export async function feedsAt(t: TestConvex, now: number): Promise<FeedsReport> {
  const admin = await asAdmin(t);
  return feedsReportAt(await admin.query(api.admin.feeds.feeds, {}), await admin.query(api.admin.feeds.owed, { now }));
}

/** One feed's row of the report at `now`. */
export async function feedAt(t: TestConvex, feed: Feed, now: number) {
  const row = (await feedsAt(t, now)).feeds.find((each) => each.feed === feed);
  if (row === undefined) throw new Error(`the report has no ${feed} row`);
  return row;
}

/** A held match between two held clubs, kicked off at `kickoff`. */
export function holdMatch(t: TestConvex, code: number, kickoff: number, clubs = { home: "Hull City", away: "Everton" }) {
  return t.run(async (ctx) => {
    await ctx.db.insert("clubs", { code: code * 10, name: clubs.home, shortName: "HOM" });
    await ctx.db.insert("clubs", { code: code * 10 + 1, name: clubs.away, shortName: "AWA" });
    await ctx.db.insert("fixtures", { code, gameweek: 8, homeClubCode: code * 10, awayClubCode: code * 10 + 1, kickoff });
  });
}

/** A match late stats read at full time at `fullTimeAt`, still in `state`: the Premier League's
 *  unless `competition` says otherwise. */
export function holdStatus(t: TestConvex, fixtureCode: number, fullTimeAt: number, state: "provisional" | "complete" = "provisional", competition?: number) {
  return t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureCode, competition, state, fullTimeAt, lastReadAt: fullTimeAt }));
}
