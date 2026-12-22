import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import { codesByOpta, fixtureCodeIn, namedMen, type MatchIds } from "../football/feedIds";
import { logFailure, outcomeOf } from "../shared/errors";
import { CRON_TRIGGER, cronRunOff, withHeartbeat } from "../heartbeats/heartbeat";
import { fplSeason, readFplPayloads, type FplPayloads } from "../football/fpl/fpl";
import { readPlSeasons } from "../football/premierLeague/plSeasons";
import type { PlSeasons } from "../football/football";
import { fplStatLines, readFplLive, type FplStatLine } from "../football/fpl/fplLive";
import { matchRecords } from "./matchRecords";
import type { matchWrites } from "./matchStats";
import { byGameweek, type DueMatch } from "../shared/dueMatches";
import { FEED_SCHEDULES } from "../shared/feedSchedule";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { matchSlots, plStatLines } from "../football/premierLeague/plMatch";
import { PL_FULL_TIME, readPlFixture, readPlFixtures, readPlPlayerStats, type RawPlFixture } from "../football/premierLeague/premierLeague";
import { matchStatsSyncFields, syncTrigger, type matchSyncOutcome } from "../schema";
import { writeScores } from "../football/matchScores";
import { plScoreRead, readEach, type ScoreReads } from "../football/scoreReads";
import { commentaryContext, delayCommentary, syncCommentary } from "../football/matchCommentary";
import { syncTeamStats } from "../football/matchTeamStats";
import { recordSideMatches, type SideMatches, type SideMatchOutcome } from "../admin/sideRuns";
import { LIVE_TICK_FEEDS } from "./liveTicks";

// Issue #27: every due match's stats from both feeds, one record per named man, upserted with
// `matchStats.upsertMatch`. `crons.ts` runs it every 10 minutes (ARCHITECTURE.md); by hand from
// the CLI: `npx convex run stats/matchStatsSync:run '{"trigger":"manual"}'`, then `stats/matchStats:latest`.

type Outcome = Infer<typeof matchStatsSyncFields.outcome>;
type MatchOutcome = Infer<typeof matchSyncOutcome>;

/** What every due match of one gameweek is read against. */
interface GameweekReads {
  gameweek: number;
  codeByOpta: Map<string, number>;
  matchIds: MatchIds;
  fplLines: FplStatLine[];
  /** The Premier League's list for the gameweek, by each match's key (`fixtureCodeIn`). */
  listed: Map<number | null, RawPlFixture>;
  /** Each match's clock as the list reads it, for the threshold lines' "~58'" (#44); a match the
   *  list gives no score for is absent, its problem on the run row. */
  clocks: Map<number, number | null>;
}

export const run = internalAction({
  args: { trigger: syncTrigger },
  returns: v.null(),
  handler: async (ctx, { trigger }) => {
    if (cronRunOff(trigger)) return null;
    const byCron = trigger === CRON_TRIGGER;
    return withHeartbeat(byCron ? "lateStats" : null, async () => {
      const ranAt = Date.now();
      let teamStats: SideMatchOutcome[] = [];
      let unseenFrom: number | undefined;
      // With nothing due: the kickoff to store, or null when it hasn't moved enough to store.
      let idleStore = undefined as number | null | undefined;
      const outcome: Outcome = await outcomeOf("match stats sync failed", async () => {
        const due = await ctx.runQuery(internal.stats.matchStatsDue.due, { now: ranAt });
        unseenFrom = due.unseenFrom;
        if (due.matches.length === 0) {
          idleStore = due.unseenMoved ? due.unseenFrom : null;
          return { ok: true as const, matches: [], waiting: [] };
        }
        const { sides, ...read } = await syncDue(ctx, due.matches, ranAt, "wait");
        teamStats = sides.teamStats;
        return { ok: true as const, ...read };
      });
      // Every 10 minutes, matches due or not, so either live tick chain that died starts again
      // (#1999, liveTicks.ts).
      if (byCron) {
        for (const feed of LIVE_TICK_FEEDS) await ctx.runMutation(internal.stats.liveTicks.arrange, { feed, ranTick: false, busy: null });
      }
      // A cron run with nothing due writes no run row (#2002, the Convex quota): the feeds page owes
      // late stats a run only while a match is unlocked (admin/feeds.ts), and Healthchecks hears it ran.
      // A run by hand still writes one, for whoever ran it to read back.
      if (byCron && idleStore !== undefined) {
        if (idleStore !== null) await ctx.runMutation(internal.stats.matchStats.recordUnseenFrom, { kickoff: idleStore });
        return null;
      }
      await ctx.runMutation(internal.stats.matchStats.record, { trigger, ranAt, outcome, unseenFrom });
      // Only its full-time reads read team stats, and the feed owes none between matches.
      await recordSideMatches(ctx, ranAt, { teamStats }, false);
      return null;
    }, FEED_SCHEDULES.matchStats.every);
  },
});

/** What a read does with a match the Premier League does not yet call full time: the sync leaves
 *  it "waiting" for a later run; the live tick (#28) writes it, provisional. */
type BeforeFullTime = "wait" | "live";

/** Each due match a gameweek at a time, since FPL's live stats and the Premier League's list come
 *  by gameweek. A gameweek whose reads fail fails each of its matches; a match that fails fails alone.
 *  `fpl` reads FPL's bootstrap and fixtures, which the live tick shares with the sheets' read. */
export async function syncDue(
  ctx: ActionCtx,
  due: DueMatch[],
  readAt: number,
  beforeFullTime: BeforeFullTime,
  fpl: () => Promise<FplPayloads> = () => readFplPayloads(ctx),
) {
  const { bootstrap, fixtures, hiddenIds, hiddenMatchIds, matchIds } = await fpl();
  const byKey = (list: RawPlFixture[]) => byFixtureCode(list, matchIds);
  const codeByOpta = codesByOpta(bootstrap.elements);
  // Read once, inside each gameweek's try: a season the Premier League doesn't list fails each due
  // match with the reason, not the whole run (#300).
  let seasons: Promise<PlSeasons> | undefined;
  let seasonList: Promise<GameweekReads["listed"]> | undefined;
  // The live tick reads each match's commentary too (#43), after its points and apart from them.
  const commentary = beforeFullTime === "live" ? commentaryContext(bootstrap, codeByOpta) : null;
  const matches: MatchOutcome[] = [];
  const waiting: number[] = [];
  const scores: ScoreReads = { reads: [], problems: [] };
  const sides: SideMatches = { teamStats: [], thresholdSteps: [] };
  for (const [gameweek, codes] of byGameweek(due)) {
    let reads: GameweekReads;
    try {
      seasons ??= readPlSeasons(fplSeason(bootstrap));
      const { current } = await seasons;
      const [live, round] = await Promise.all([readFplLive(gameweek), readPlFixtures(current, gameweek)]);
      const fplLines = fplStatLines(live, bootstrap.elements, fixtures, hiddenIds, hiddenMatchIds);
      const listed = byKey(round);
      // A postponed match FPL moves to another gameweek stays in the Premier League's list for the
      // one it was first set in (#2044), so one this gameweek's list leaves out is looked for in
      // the season's, read once a run.
      if (codes.some((fixtureCode) => !listed.has(fixtureCode))) {
        seasonList ??= readPlFixtures(current).then(byKey);
        const all = await seasonList;
        for (const fixtureCode of codes) {
          const moved = all.get(fixtureCode);
          if (!listed.has(fixtureCode) && moved !== undefined) listed.set(fixtureCode, moved);
        }
      }
      const scored = dueScores(listed, codes);
      reads = { gameweek, codeByOpta, matchIds, fplLines, listed, clocks: new Map(scored.reads.map((read) => [read.fixtureCode, read.minutes])) };
      scores.reads.push(...scored.reads);
      scores.problems.push(...scored.problems);
    } catch (error: unknown) {
      const message = logFailure(`gameweek ${gameweek}'s reads failed`, error);
      const failed = codes.map((fixtureCode) => ({ fixtureCode, ok: false as const, error: message }));
      matches.push(...failed);
      // The live tick owes each live match a side row, so its failure is on them too (#883).
      if (beforeFullTime === "live") {
        sides.teamStats.push(...failed);
        sides.thresholdSteps.push(...failed);
        await delayLivePoints(ctx, codes, readAt);
      }
      if (commentary !== null) await delayCommentary(ctx, codes, message, readAt);
      continue;
    }
    for (const fixtureCode of codes) {
      try {
        const synced = await syncMatch(ctx, fixtureCode, reads, readAt, beforeFullTime);
        if (synced === null) waiting.push(fixtureCode);
        else {
          matches.push(synced.outcome);
          if (synced.thresholdSteps !== null) sides.thresholdSteps.push(synced.thresholdSteps);
        }
      } catch (error: unknown) {
        matches.push({ fixtureCode, ok: false, error: logFailure(`match ${fixtureCode} failed`, error) });
        if (beforeFullTime === "live") await delayLivePoints(ctx, [fixtureCode], readAt);
      }
      const listed = reads.listed.get(fixtureCode);
      if (commentary !== null) await syncCommentary(ctx, fixtureCode, listed, commentary, readAt);
      // Its five team stats (#45) while it is live, and at full time, apart from its points.
      if (beforeFullTime === "live" || listed?.status === PL_FULL_TIME) sides.teamStats.push(await syncTeamStats(ctx, fixtureCode, listed));
    }
  }
  return { matches, waiting, scores: await writeDueScores(ctx, readAt, scores), sides };
}

/** Each live match's points marked delayed, its read having failed (spec/10 `S10.12`). Never
 *  throws: a failure is logged, and stops neither the tick nor another match. */
export async function delayLivePoints(ctx: ActionCtx, fixtureCodes: number[], readAt: number): Promise<void> {
  try {
    await ctx.runMutation(internal.stats.liveStats.delayLivePoints, { fixtureCodes, readAt });
  } catch (error: unknown) {
    logFailure(`marking match ${fixtureCodes.join(", ")}'s live points delayed failed`, error);
  }
}

/** The due matches' scores written; a failed write fails each read's score on the run row, not
 *  the run, whose matches are already saved. */
async function writeDueScores(ctx: ActionCtx, readAt: number, scores: ScoreReads) {
  try {
    return await writeScores(ctx, { feed: "pl", competition: PREMIER_LEAGUE, readAt }, scores);
  } catch (error: unknown) {
    const problem = logFailure("writing the due matches' scores failed", error);
    const unwritten = scores.reads.map(({ fixtureCode }) => ({ fixtureCode, problem }));
    return { received: scores.reads.length + scores.problems.length, written: 0, problems: [...scores.problems, ...unwritten] };
  }
}

/** A Premier League list by each match's key. */
function byFixtureCode(list: RawPlFixture[], matchIds: MatchIds): GameweekReads["listed"] {
  return new Map(list.map((each) => [fixtureCodeIn(each, matchIds), each]));
}

/** Each due match's score from the Premier League's list. One the list leaves out is `syncMatch`'s
 *  to fail. */
function dueScores(listed: GameweekReads["listed"], codes: number[]): ScoreReads {
  const found = codes.flatMap((fixtureCode) => {
    const fixture = listed.get(fixtureCode);
    return fixture === undefined ? [] : [{ fixtureCode, fixture }];
  });
  return readEach(found, ({ fixtureCode }) => fixtureCode, ({ fixture, fixtureCode }) => plScoreRead(fixture, fixtureCode));
}

/** One match: its sheets and every named man's Premier League stats, merged with FPL's and
 *  upserted; before full time, null if waiting, or written as live, its threshold steps with it. */
async function syncMatch(
  ctx: ActionCtx,
  fixtureCode: number,
  { gameweek, codeByOpta, matchIds, fplLines, listed, clocks }: GameweekReads,
  readAt: number,
  beforeFullTime: BeforeFullTime,
): Promise<{ outcome: MatchOutcome; thresholdSteps: SideMatchOutcome | null } | null> {
  const summary = listed.get(fixtureCode);
  if (summary === undefined) throw new Error(`the Premier League lists no match ${fixtureCode} in gameweek ${gameweek}`);
  if (summary.status === undefined) throw new Error(`PL fixture ${summary.id} carries no status`);
  const fullTime = summary.status === PL_FULL_TIME;
  if (!fullTime && beforeFullTime === "wait") return null;
  const fixture = await readPlFixture(summary.id);
  // Its records need only who started, so a sheet that does not draw its starters (#2967) is
  // reported on the run row and logged, and its men are still read.
  const { slots, unmatched, faults } = matchSlots(fixture, codeByOpta, { onFault: "report", matchIds });
  for (const fault of faults) logFailure(`match ${fixtureCode}'s sheet`, fault);
  const sheetFaults = faults.length > 0 ? { sheetFaults: faults } : {};
  const reads = new Map(
    await Promise.all(namedMen(fixture).map(async (man) => [man.id, await readPlPlayerStats(man.id, fixture.id)] as const)),
  );
  const { lines } = plStatLines(fixture, reads, codeByOpta, matchIds);
  const records = matchRecords(fixtureCode, slots, fplLines, lines);
  const matchOutcome = (written: Infer<typeof matchWrites>): MatchOutcome => ({ fixtureCode, ok: true, ...written, players: records.length, unmatched, ...sheetFaults });
  if (fullTime) {
    const written = await ctx.runMutation(internal.stats.matchStats.upsertMatch, { fixtureCode, competition: PREMIER_LEAGUE, readAt, records });
    return { outcome: matchOutcome(written), thresholdSteps: null };
  }
  const { thresholdSteps, ...written } = await ctx.runMutation(internal.stats.liveStats.upsertLive, {
    fixtureCode,
    competition: PREMIER_LEAGUE,
    readAt,
    minute: clocks.get(fixtureCode) ?? null,
    records,
  });
  return { outcome: matchOutcome(written), thresholdSteps };
}
