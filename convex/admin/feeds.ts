import { v, type Infer } from "convex/values";
import { internalMutation, query, type QueryCtx } from "../_generated/server";
import { lateAfterMsOf, statCorrectionWindowMs } from "./platformSettings";
import { stateOfRow, type FeedState } from "./feedState";
import { emailLate, lastEmailedAt } from "./feedFailureEmails";
import { timedJobsOn } from "../heartbeats/heartbeat";
import { earliestOf } from "../gameweeks/deadline";
import { feedStatusOf } from "./feedStatuses";
import { takeShown } from "../shared/cappedRead";
import { competitionOnly, premierLeagueOnly } from "../shared/competitions";
import { fixtureByCode } from "../football/matches/fixtures";
import { adminOf } from "../shared/leagueAccess";
import { findClubByCode, playerByCode, playerNameOf } from "../football/clubs/players";
import { FEED_SCHEDULES, FEEDS, feedValidator, isPerCompetition, lateAfterMs, type Feed } from "../football/feed/feedSchedule";
import { sportmonksLiveMatches } from "../football/feed/sportmonksLive";
import { dueSheetsAt, sheetsOpenAt } from "../football/feed/sportmonksTeamSheets";
import { competitionsHeld, positionsCompetitions } from "../football/feed/sportmonksSync";
import { MINUTE_MS, seasonStartAt } from "../shared/time";
import { lateStatChange } from "../schema";
import { matchRecordsOf } from "../stats/matchRecordReads";

// The admin's feeds page (#35; spec/15 The admin): when each feed last arrived and whether it is
// late or failing, the matches whose scoring is behind, and stat corrections after a lock.
//
// Lateness needs the time, and a query must not read the clock: Convex caches a query by its
// arguments and re-runs it only when the data it read changes, so a stopped feed, which changes
// nothing, would never turn late (convex/_generated/ai/guidelines.md). So the page reads in two
// (#2500): `feeds`, each feed's status row and the corrections, which takes no time and is read
// again only when they change; and `owed`, from when each feed owes a success and the matches
// behind, which the screen asks with `now`, moved on each minute. The screen judges each feed
// against the minute with `feedsReportAt` (feedState.ts).

/** Matches behind, and late corrections, the page lists at most: newest corrections first. */
export const BEHIND_SHOWN = 20;
export const CORRECTIONS_SHOWN = 20;

const feedRead = v.object({
  feed: feedValidator,
  /** For a feed run a competition at a time, the competition this row is: one row each that is on (#1414). */
  competition: v.optional(v.string()),
  /** Its league id, which `owed`'s live kickoffs and unlocked matches name it by. */
  competitionId: v.optional(v.number()),
  lastRun: v.union(v.object({ ranAt: v.number(), failure: v.union(v.string(), v.null()), betweenSeasons: v.optional(v.boolean()) }), v.null()),
  lastSuccessAt: v.union(v.number(), v.null()),
  /** The newest failure among the runs looked back on (`RUNS_READ`), and when its run started. */
  lastError: v.union(
    v.object({
      at: v.number(),
      error: v.string(),
      /** The Premier League matches it is about that the football sync holds, each linked to its
       *  page (S15.5), which shows no other competition's. */
      matches: v.array(v.object({ fixtureCode: v.number(), match: v.object({ home: v.string(), away: v.string() }) })),
    }),
    v.null(),
  ),
  /** The first run to fail after its last success, while its last run failed; null if not held. */
  failingSince: v.union(v.number(), v.null()),
  /** When the admin was last emailed that it failed or was late (S15.6, S15.10); null for never. */
  emailedAt: v.union(v.number(), v.null()),
  /** Its expected gap, the admin's to set (S15.10): with no success for longer, it is late. Null
   *  for a feed no cron runs, which can't be late. */
  lateAfterMs: v.number(),
});

/** A match by its clubs' names; null if the football sync holds no such match or club. */
const matchNamed = v.union(v.object({ home: v.string(), away: v.string() }), v.null());

const feedsRead = v.object({
  feeds: v.array(feedRead),
  /** Whether more corrections came than `corrections` lists: the page says so, never a silent cut. */
  moreCorrections: v.boolean(),
  /** Each league whose broken rules make the football feed skip it, and when it last did. */
  skippedLeagues: v.array(v.object({ leagueId: v.id("leagues"), name: v.string(), skippedAt: v.number() })),
  corrections: v.array(
    v.object({
      fixtureCode: v.number(),
      match: matchNamed,
      playerCode: v.number(),
      player: v.union(v.string(), v.null()),
      seenAt: v.number(),
      changes: v.array(lateStatChange),
    }),
  ),
});
export type FeedsRead = Infer<typeof feedsRead>;

const nullableTime = v.union(v.number(), v.null());

const feedsOwed = v.object({
  /** The time the feeds are judged at, for the screen's "ago". */
  now: v.number(),
  /** From when each feed that owes a success only at times owes one (`owedSinceAt`); null while it owes none. */
  owedSince: v.object({ teamSheets: nullableTime }),
  /** Each Sportmonks match live now, by its competition's league id: its live tick owes a success
   *  from the first kickoff, and so, for the Premier League, do the team stats and the threshold lines. */
  liveKickoffs: v.array(v.object({ competition: v.number(), kickoff: v.number() })),
  /** The first full time among each competition's matches this season not yet locked, for those with
   *  one: its late stats owe a success from then, as a run with none due writes no row (#2002). */
  unlockedFrom: v.array(v.object({ competition: v.number(), fullTimeAt: v.number() })),
  /** Matches at full time still provisional when their correction window closed (spec/07):
   *  a feed's record is missing, so their points can't lock. `missing` names each man who played
   *  with no stats. Longest behind first. */
  behind: v.array(v.object({ fixtureCode: v.number(), match: matchNamed, fullTimeAt: v.number(), missing: v.array(v.string()) })),
  /** Whether more are behind than `behind` lists. */
  moreBehind: v.boolean(),
});
export type FeedsOwed = Infer<typeof feedsOwed>;

/** The page as the admin sees it: each feed judged at `now`. */
export type FeedsReport = Omit<FeedsRead, "feeds"> &
  Omit<FeedsOwed, "owedSince" | "liveKickoffs" | "unlockedFrom"> & {
    feeds: {
      feed: FeedsRead["feeds"][number]["feed"];
      competition?: string;
      state: FeedState;
      /** Since when it has been late or failing; null in any other state, or where it isn't held. */
      stateSince: number | null;
      lastRunAt: number | null;
      lastSuccessAt: number | null;
      lastError: FeedsRead["feeds"][number]["lastError"];
      emailedAt: number | null;
    }[];
  };

export const feeds = query({
  args: {},
  returns: feedsRead,
  handler: async (ctx) => {
    await adminOf(ctx);
    const feeds = await feedRows(ctx);
    const corrections = [];
    const latestCorrections = await takeShown(ctx.db.query("lateStatCorrections").order("desc"), CORRECTIONS_SHOWN);
    for (const { fixtureCode, playerCode, seenAt, changes } of latestCorrections.rows) {
      const player = await playerByCode(ctx, playerCode);
      corrections.push({ fixtureCode, match: await matchName(ctx, fixtureCode), playerCode, player: player?.name ?? null, seenAt, changes });
    }
    return { feeds, moreCorrections: latestCorrections.more, corrections, skippedLeagues: await skippedLeaguesNow(ctx) };
  },
});

/** Each feed's row, one run a competition at a time having one for each competition that is on
 *  (#1414), or is on and read for positions, so one failing never hides another. */
async function feedRows(ctx: QueryCtx): Promise<Infer<typeof feedRead>[]> {
  const competitionsOn = (await competitionsHeld(ctx)).filter((each) => each.on);
  const readForPositions = await positionsCompetitions(ctx);
  const gaps = await lateAfterMsOf(ctx);
  const feeds: Infer<typeof feedRead>[] = [];
  for (const feed of FEEDS) {
    const lateAfterMs = gaps[feed];
    if (!isPerCompetition(feed)) {
      feeds.push({ feed, lateAfterMs, ...(await shownStatusOf(ctx, feed)), emailedAt: await lastEmailedAt(ctx, feed) });
      continue;
    }
    for (const { name, competition } of feed === "sportmonksPositions" ? readForPositions : competitionsOn) {
      feeds.push({ feed, competition: name, competitionId: competition, lateAfterMs, ...(await shownStatusOf(ctx, feed, competition)), emailedAt: await lastEmailedAt(ctx, feed, competition) });
    }
  }
  return feeds;
}

/** A feed's status, its last error's matches named. */
async function shownStatusOf(ctx: QueryCtx, feed: Feed, competition?: number) {
  const { lastError, ...status } = await feedStatusOf(ctx, feed, competition);
  if (lastError === null) return { ...status, lastError };
  const matches = [];
  for (const fixtureCode of lastError.fixtureCodes) {
    const match = await matchName(ctx, fixtureCode);
    if (match !== null) matches.push({ fixtureCode, match });
  }
  return { ...status, lastError: { at: lastError.at, error: lastError.error, matches } };
}

/** The leagues the football feed skips now, the latest skipped first; none being deleted. */
async function skippedLeaguesNow(ctx: QueryCtx): Promise<FeedsRead["skippedLeagues"]> {
  const skipped: FeedsRead["skippedLeagues"] = [];
  for (const { leagueId, skippedAt } of await ctx.db.query("skippedLeagues").collect()) {
    const league = await ctx.db.get("leagues", leagueId);
    if (league !== null && league.deletion === undefined) skipped.push({ leagueId, name: league.name, skippedAt });
  }
  return skipped.sort((one, other) => other.skippedAt - one.skippedAt);
}

export const owed = query({
  args: { now: v.number() },
  returns: feedsOwed,
  handler: async (ctx, { now }) => {
    await adminOf(ctx);
    return await owedAt(ctx, now);
  },
});

/** How often the check for late feeds runs (crons.ts): as often as a live tick can be late by
 *  default, 5 minutes. */
export const LATE_CHECK_EVERY = { minutes: lateAfterMs(FEED_SCHEDULES.sportmonksLive) / MINUTE_MS };

/** Every `LATE_CHECK_EVERY`, emails the admin about each feed late now (S15.10), as a failing one's run
 *  does: at most once a day for each feed (feedFailureEmails.ts). Only where timed jobs are on, as
 *  elsewhere no feed runs, so every one would be late. */
export const emailLateFeeds = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!timedJobsOn()) return null;
    const owed = await owedAt(ctx, Date.now());
    for (const row of await feedRows(ctx)) {
      if (stateOfRow(row, owed) !== "late") continue;
      const of = row.competitionId === undefined || row.competition === undefined ? null : { competition: row.competitionId, name: row.competition };
      await emailLate(ctx, row.feed, owed.now, { lateAfterMs: row.lateAfterMs, lastSuccessAt: row.lastSuccessAt }, of);
    }
    return null;
  },
});

/** From when each feed owes a success at `now`, and this season's Premier League matches behind, as
 *  no league scores another competition's (S20.39) and no late stats read a past season's
 *  (S20.40): the page's `owed`. */
async function owedAt(ctx: QueryCtx, now: number): Promise<FeedsOwed> {
  const live = await sportmonksLiveMatches(ctx, now);
  const windowMs = await statCorrectionWindowMs(ctx);
  const provisional = await takeShown(
    ctx.db
      .query("matchStatsStatus")
      .withIndex("by_state_and_fullTimeAt", (q) => q.eq("state", "provisional").gte("fullTimeAt", seasonStartAt(now)).lt("fullTimeAt", now - windowMs))
      .filter(premierLeagueOnly),
    BEHIND_SHOWN,
  );
  const behind = [];
  for (const { fixtureCode, fullTimeAt } of provisional.rows) {
    behind.push({ fixtureCode, match: await matchName(ctx, fixtureCode), fullTimeAt, missing: await menWithNoStats(ctx, fixtureCode) });
  }
  return {
    now,
    owedSince: await owedSinceAt(ctx, now),
    liveKickoffs: live.map(({ competition, kickoff }) => ({ competition, kickoff })),
    unlockedFrom: await unlockedFromAt(ctx, now),
    behind,
    moreBehind: provisional.more,
  };
}

/** From when the feeds owed a success only at times owe one (`judgeFeed`): the
 *  team sheets from the first due match's hour before kickoff, and none otherwise. What the others owe:
 *  feedState.ts's `owedSinceOf`. */
async function owedSinceAt(ctx: QueryCtx, now: number): Promise<FeedsOwed["owedSince"]> {
  const teamSheets = earliestOf((await dueSheetsAt(ctx, now)).map((match) => sheetsOpenAt(match.kickoff)));
  return { teamSheets };
}

/** `owed`'s `unlockedFrom`: only of the competitions that are on, as late stats read no other's. */
async function unlockedFromAt(ctx: QueryCtx, now: number): Promise<FeedsOwed["unlockedFrom"]> {
  const firstUnlocked = (competition: number, state: "provisional" | "complete") =>
    ctx.db
      .query("matchStatsStatus")
      .withIndex("by_state_and_fullTimeAt", (q) => q.eq("state", state).gte("fullTimeAt", seasonStartAt(now)))
      .filter(competitionOnly(competition))
      .first();
  const found: FeedsOwed["unlockedFrom"] = [];
  for (const { competition, on } of await competitionsHeld(ctx)) {
    if (!on) continue;
    const unlocked = [await firstUnlocked(competition, "provisional"), await firstUnlocked(competition, "complete")];
    const fullTimeAt = earliestOf(unlocked.flatMap((status) => (status === null ? [] : [status.fullTimeAt])));
    if (fullTimeAt !== null) found.push({ competition, fullTimeAt });
  }
  return found;
}

/** The men who played in a match whose own stats haven't arrived, by name. */
async function menWithNoStats(ctx: QueryCtx, fixtureCode: number): Promise<string[]> {
  const rows = await matchRecordsOf(ctx, fixtureCode, "the men with no stats");
  return await Promise.all(rows.filter(({ played, arrived }) => played === true && !arrived).map(({ playerCode }) => playerNameOf(ctx, playerCode)));
}

async function matchName(ctx: QueryCtx, fixtureCode: number): Promise<Infer<typeof matchNamed>> {
  const fixture = await fixtureByCode(ctx, fixtureCode);
  if (fixture === null) return null;
  const [home, away] = await Promise.all([clubName(ctx, fixture.homeClubCode), clubName(ctx, fixture.awayClubCode)]);
  return home === null || away === null ? null : { home, away };
}

async function clubName(ctx: QueryCtx, code: number): Promise<string | null> {
  return (await findClubByCode(ctx, code))?.name ?? null;
}
