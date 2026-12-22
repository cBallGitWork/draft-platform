import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "../../_generated/server";
import { errorMessage, logFailure } from "../../shared/errors";
import { withHeartbeat } from "../../heartbeats/heartbeat";
import { FEED_SCHEDULES } from "../../shared/feedSchedule";
import { afterRunLogged } from "../../admin/feedStatuses";
import { LIVE_WINDOW_MS } from "../../shared/dueMatches";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { MATCH_RECORDS_MOST } from "../../stats/matchRecordReads";
import { ruledAssist, scoreRead, sideRunFields, sportmonksEvent, sportmonksLineupMan, sportmonksPlayerMatchRecord, sportmonksTickFields, sideMatchOutcome } from "../../schema";
import { getData, liveFixturesUrl, MULTI_FIXTURES_MAX, sides, sportmonksToken } from "./sportmonks";
import { mapSportmonksMatch } from "./sportmonksMatch";
import { blankGoalAssists } from "./sportmonksAssists";
import { halfTimeReached, sportmonksPlayerStats, withLastRead } from "./sportmonksPlayerStats";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { scoreOf, upsertScore } from "../matchScores";
import { competitionNamed, competitionsHeld } from "./sportmonksSync";
import { sameValue } from "../../scouting/scoutingPlayers";
import { noteFirstMinutes } from "./firstMinutes";
import { chainedTick } from "../../stats/liveTicksChained";

// Sportmonks' live tick (#1391), run every minute as `liveStatsSync` is, from kickoff while a match
// is on and asleep between (#1999, stats/liveTicks.ts): each match of a competition that is on
// (#1414), from kickoff until its stats are whole at full time, read with its competition's others
// in one call, with its lineups (starters, bench, formation places), each man's running totals
// (`lineups.details`) and its events timeline, written over the last read, and each man's match stats
// worked out from them (#1415, sportmonksPlayerStats.ts). No match on, no call
// and no row; otherwise a row a tick for each competition with a match on, each match read or why
// not, which the feeds page judges and a failure of emails the admin. Where the deployment has no
// `SPORTMONKS_API_TOKEN` it does nothing.

type MatchOutcome = Infer<typeof sideMatchOutcome>;

/** What the log says, before the error, when a tick fails whole. */
export const SPORTMONKS_TICK_FAILED_LOG = "Sportmonks live tick failed";

const liveMatch = v.object({ fixtureCode: v.number(), kickoff: v.number(), competition: v.number() });

/** The matches of the competitions that are on being played at `now`: kicked off within the live
 *  window, not dropped, and not yet over. A match at full time is read on until every man who
 *  played has his stats (`S07.10`, `S07.13`), as the read that finds full time can come before
 *  Sportmonks has sent them all. A match held under no competition yet waits for the six-hourly
 *  read to name one. */
export async function sportmonksLiveMatches(ctx: QueryCtx, now: number): Promise<Infer<typeof liveMatch>[]> {
  const on = new Set((await competitionsHeld(ctx)).filter((each) => each.on).map(({ competition }) => competition));
  const kickedOff = ctx.db
    .query("fixtures")
    .withIndex("by_kickoff", (q) => q.gt("kickoff", now - LIVE_WINDOW_MS).lte("kickoff", now));
  const found = [];
  // Uncapped: matches kicked off within one window, at most a round's few in each competition.
  for await (const { code, kickoff, droppedAt, competition } of kickedOff) {
    if (droppedAt !== undefined || kickoff === null || competition === undefined || !on.has(competition)) continue;
    const score = await scoreOf(ctx, code);
    if (score?.state === "fullTime" && (await statsWhole(ctx, code))) continue;
    found.push({ fixtureCode: code, kickoff, competition });
  }
  return found;
}

/** Whether the match's players' stats are held and complete: `writePlayerStats` gives every man's
 *  row the match's one state, so any row tells. */
async function statsWhole(ctx: QueryCtx, fixtureCode: number): Promise<boolean> {
  const record = await ctx.db
    .query("sportmonksPlayerMatchStats")
    .withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", fixtureCode))
    .first();
  return record?.state === "complete";
}

export const live = internalQuery({
  args: { now: v.number() },
  returns: v.array(liveMatch),
  handler: (ctx, { now }) => sportmonksLiveMatches(ctx, now),
});

export const tick = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const token = sportmonksToken();
    if (token === null) return null;
    return chainedTick(ctx, "sportmonksLive", () =>
      withHeartbeat("sportmonksLiveTick", async () => {
        const ranAt = Date.now();
        let live: Infer<typeof liveMatch>[];
        try {
          live = await ctx.runQuery(internal.football.sportmonks.sportmonksLive.live, { now: ranAt });
        } catch (error: unknown) {
          // Before any competition is known, a failure is the tick's own, on no competition's row.
          const outcome = { ok: false as const, error: logFailure(SPORTMONKS_TICK_FAILED_LOG, error) };
          await ctx.runMutation(internal.football.sportmonks.sportmonksLive.recordTick, { ranAt, outcome });
          return null;
        }
        // Each competition with a match on is its own row: one the plan refuses fails alone.
        for (const competition of new Set(live.map((match) => match.competition))) {
          const codes = live.filter((match) => match.competition === competition).map(({ fixtureCode }) => fixtureCode);
          const outcome = await tickCompetition(ctx, token, competition, codes, ranAt);
          await ctx.runMutation(internal.football.sportmonks.sportmonksLive.recordTick, { competition, ranAt, outcome });
        }
        return live.length > 0;
      }, FEED_SCHEDULES.sportmonksLive.every),
    );
  },
});

/** The most matches of one competition read whole to find a round's: a season's 380, with room. */
const COMPETITION_MATCHES_MOST = 2000;

/** A round's matches, by Sportmonks' ids: the ones of `competition`'s gameweek not dropped. */
export const roundMatches = internalQuery({
  args: { competition: v.number(), gameweek: v.number() },
  returns: v.array(v.number()),
  handler: async (ctx, { competition, gameweek }) => {
    const held = await takeAllOrThrow(
      ctx.db.query("fixtures").withIndex("by_competition", (q) => q.eq("competition", competition)),
      COMPETITION_MATCHES_MOST,
      `Competition ${competition} holds more than ${COMPETITION_MATCHES_MOST} matches, so its gameweek ${gameweek} would be cut short`,
    );
    return held.filter((match) => match.gameweek === gameweek && match.droppedAt === undefined).map(({ code }) => code);
  },
});

/** A played round read once, as the live tick reads a match being played (#1422): the points
 *  comparison needs a whole gameweek's stats, and a deployment whose timed jobs are off (S20.23)
 *  never ticked through it. Run from the CLI:
 *  `npx convex run football/sportmonks/sportmonksLive:readRound '{"competition":8,"gameweek":13}'`. */
export const readRound = internalAction({
  args: { competition: v.number(), gameweek: v.number() },
  returns: v.array(sideMatchOutcome),
  handler: async (ctx, args) => {
    const token = sportmonksToken();
    if (token === null) throw new Error(`This deployment has no ${SPORTMONKS} token, so gameweek ${args.gameweek} can't be read`);
    const codes = await ctx.runQuery(internal.football.sportmonks.sportmonksLive.roundMatches, args);
    if (codes.length === 0) throw new Error(`Competition ${args.competition} holds no matches in gameweek ${args.gameweek}`);
    const outcome = await tickCompetition(ctx, token, args.competition, codes, Date.now());
    if (!outcome.ok) throw new Error(outcome.error);
    return outcome.matches;
  },
});

/** One competition's live matches read, `MULTI_FIXTURES_MAX` to a call, and written. */
async function tickCompetition(
  ctx: ActionCtx,
  token: string,
  competition: number,
  live: number[],
  ranAt: number,
): Promise<Infer<typeof sideRunFields.outcome>> {
  try {
    const matches: MatchOutcome[] = [];
    for (let start = 0; start < live.length; start += MULTI_FIXTURES_MAX) {
      const codes = live.slice(start, start + MULTI_FIXTURES_MAX);
      const { data } = await getData<RawFixture[]>(liveFixturesUrl(codes), token);
      for (const fixtureCode of codes) matches.push(await writeLiveMatch(ctx, competition, fixtureCode, data, ranAt));
    }
    return { ok: true, matches };
  } catch (error: unknown) {
    return { ok: false, error: logFailure(SPORTMONKS_TICK_FAILED_LOG, error) };
  }
}

/** One match from a live read, written; a match the read left out, or one it couldn't map, is
 *  that match's failure on the row, and the rest go on. */
async function writeLiveMatch(ctx: ActionCtx, competition: number, fixtureCode: number, read: RawFixture[], readAt: number): Promise<MatchOutcome> {
  try {
    const raw = read.find((match) => match.id === fixtureCode);
    if (raw === undefined) throw new Error(`${SPORTMONKS} sent no match ${fixtureCode}`);
    const match = mapSportmonksMatch(raw);
    const { score, men, events } = match;
    const ruledAssists = blankGoalAssists(match);
    await ctx.runMutation(internal.football.sportmonks.sportmonksLive.writeMatch, { competition, score, men, events, ruledAssists, readAt });
    // The score and lineups are written first: a match whose stats can't be worked out still shows.
    try {
      const { home, away } = sides(raw);
      const records = sportmonksPlayerStats({ score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(raw.state_id), men, events });
      await ctx.runMutation(internal.football.sportmonks.sportmonksLive.writePlayerStats, { fixtureCode, records });
    } catch (error: unknown) {
      throw new Error(`${PLAYER_STATS_FAILED}: ${errorMessage(error)}`);
    }
    return { fixtureCode, ok: true };
  } catch (error: unknown) {
    return { fixtureCode, ok: false, error: errorMessage(error) };
  }
}

/** What a match's failure says, before the error, when its players' stats couldn't be worked out. */
export const PLAYER_STATS_FAILED = "players' stats";

/** One match's players' stats, replaced whole, except that a man who played and has no stats row in
 *  the newest read keeps his last read (`withLastRead`, `S07.13`): a man it no longer names who
 *  never played loses his row. A row the read leaves as it was isn't written again (#2000: the free
 *  plan's database I/O). */
export const writePlayerStats = internalMutation({
  args: { fixtureCode: v.number(), records: v.array(sportmonksPlayerMatchRecord) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, records: read }) => {
    const held = await takeAllOrThrow(
      ctx.db.query("sportmonksPlayerMatchStats").withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", fixtureCode)),
      MATCH_RECORDS_MOST,
      `Match ${fixtureCode} holds more than ${MATCH_RECORDS_MOST} players' stats, so their rewrite would be cut short`,
    );
    const records = withLastRead(
      read,
      held.map(({ _id, _creationTime, ...record }) => record),
    );
    const byPlayer = new Map(held.map((row) => [row.playerCode, row]));
    for (const record of records) {
      const row = byPlayer.get(record.playerCode);
      byPlayer.delete(record.playerCode);
      if (row === undefined) {
        await ctx.db.insert("sportmonksPlayerMatchStats", record);
        continue;
      }
      const { _id, _creationTime, ...stored } = row;
      if (!sameValue(stored, record)) await ctx.db.replace("sportmonksPlayerMatchStats", _id, record);
    }
    for (const gone of byPlayer.values()) await ctx.db.delete("sportmonksPlayerMatchStats", gone._id);
    return null;
  },
});

/** One match's live read: its score, and its lineups, events and blank goals' ruled assists
 *  (spec/24) replaced whole, each man playing his first minute of its competition noted (#1421).
 *  What a read leaves as it was isn't written again only to move `readAt` on, which nothing reads
 *  (#2000). */
export const writeMatch = internalMutation({
  args: {
    competition: v.number(),
    score: scoreRead,
    men: v.array(sportmonksLineupMan),
    events: v.array(sportmonksEvent),
    ruledAssists: v.array(ruledAssist),
    readAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { competition, score, men, events, ruledAssists, readAt }) => {
    await upsertScore(ctx, { ...score, feed: "sportmonksLive", competition, readAt });
    const { fixtureCode } = score;
    const held = await ctx.db
      .query("sportmonksMatches")
      .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
      .unique();
    await noteFirstMinutes(ctx, fixtureCode, men, held?.men ?? [], readAt);
    const row = { fixtureCode, men, events, ruledAssists, readAt };
    if (held === null) await ctx.db.insert("sportmonksMatches", row);
    else if (!sameValue({ men: held.men, events: held.events, ruledAssists: held.ruledAssists }, { men, events, ruledAssists })) {
      await ctx.db.replace("sportmonksMatches", held._id, row);
    }
    return null;
  },
});

export const recordTick = internalMutation({
  args: sportmonksTickFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("sportmonksLiveTicks", row);
    await afterRunLogged(ctx, "sportmonksLive", row, await competitionNamed(ctx, row.competition));
    return null;
  },
});
