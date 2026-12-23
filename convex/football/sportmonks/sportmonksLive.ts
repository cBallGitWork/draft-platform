import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "../../_generated/server";
import { errorMessage, logFailure } from "../../shared/errors";
import { withHeartbeat } from "../../heartbeats/heartbeat";
import { FEED_SCHEDULES } from "../../shared/feedSchedule";
import { afterRunLogged } from "../../admin/feedStatuses";
import { LIVE_WINDOW_MS } from "../../shared/dueMatches";
import { inPremierLeague } from "../../shared/competitions";
import { anyLiveScores } from "../../shared/liveScoreRows";
import { recordSideMatches, type SideMatches, type SideMatchOutcome } from "../../admin/sideRuns";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { statusOf } from "../../stats/matchStats";
import type { PlayerMatchRecord } from "../../stats/matchRecords";
import { ruledAssist, scoreRead, sideRunFields, sportmonksEvent, sportmonksLineupMan, sportmonksTickFields, sideMatchOutcome } from "../../schema";
import { getData, liveFixturesUrl, MULTI_FIXTURES_MAX, sides, sportmonksToken } from "./sportmonks";
import { calledNeverPlayed, mapSportmonksMatch, type SportmonksMatch } from "./sportmonksMatch";
import { blankGoalAssists, settledByStats, type RuledAssist } from "./sportmonksAssists";
import { goalsOf, halfTimeReached, secondHalfStarted, sportmonksPlayerStats } from "./sportmonksPlayerStats";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { delayCommentary, syncCommentary } from "../matchCommentary";
import type { ScoreRead } from "../scoreReads";
import { commentLines, heldCommentLines } from "./sportmonksCommentLines";
import { sportmonksCommentaryRead } from "./sportmonksCommentary";
import { syncTeamStats } from "./sportmonksTeamStats";
import { stillPlaying, upsertScore } from "../matchScores";
import { competitionNamed, competitionsHeld } from "./sportmonksSync";
import { sameValue } from "../../scouting/scoutingPlayers";
import { noteFirstMinutes } from "./firstMinutes";
import { dueSheetsAt, syncTeamSheets } from "./sportmonksTeamSheets";
import { chainedTick, delayLivePoints } from "../../stats/liveTicksChained";

// Sportmonks' live tick (#1391), run every minute as `liveStatsSync` is, from kickoff while a match
// is on and asleep between (#1999, stats/liveTicks.ts): each match of a competition that is on
// (#1414), from kickoff until its stats are whole at full time, read with its competition's others
// in one call, with its lineups (starters, bench, formation places), each man's running totals
// (`lineups.details`) and its events timeline, written over the last read, and each man's match stats
// worked out from them (#1415, sportmonksPlayerStats.ts), written to `playerMatchStats` by the site's
// one pair of match stats writers (S20.39, #3470). A match it couldn't read keeps its points as last
// read, marked delayed (spec/10 `S10.12`). While a Premier League match is on, every league's live
// gameweek is scored once a tick (table/liveScores.ts), and the first tick with none on clears
// those rows. A Premier League match's commentary is written from the same read (#1426,
// sportmonksCommentary.ts), and so are its five team stats, on their own feed's row
// (sportmonksTeamStats.ts); neither stops its points. In the hour before a Premier League match its team sheets are read too, apart, on their
// own feed's row (sportmonksTeamSheets.ts, #1426). No match on, no call and no row; otherwise a row a tick for each competition with a
// match on, each match read or why not, which the feeds page judges and a failure of emails the
// admin. Where the deployment has no `SPORTMONKS_API_TOKEN` it does nothing.

type MatchOutcome = Infer<typeof sideMatchOutcome>;

/** What the log says, before the error, when a tick fails whole. */
export const SPORTMONKS_TICK_FAILED_LOG = "Sportmonks live tick failed";

const liveMatch = v.object({ fixtureCode: v.number(), kickoff: v.number(), competition: v.number(), gameweek: v.union(v.number(), v.null()) });
type LiveMatch = Infer<typeof liveMatch>;

/** What the tick reads at its start, in one query: the matches live, those whose team sheets are due
 *  (`dueSheetsAt`), and whether any league holds a live score row, which the tick clears once no
 *  Premier League match is live. */
const liveNow = v.object({ matches: v.array(liveMatch), sheets: v.array(v.number()), liveScoresHeld: v.boolean() });

/** The matches of the competitions that are on being played at `now`: kicked off within the live
 *  window, not dropped, and with its score still being played or its stats not yet whole. A match at
 *  full time is read on until every man who played has his stats (`S07.10`, `S07.13`), as the read
 *  that finds full time can come before Sportmonks has sent them all. One whose held score is still
 *  being played is read on whatever its stats say: the admin's abandoned mark locks them mid-play
 *  (`S05.7`), and only this feed's own read can move the live score it wrote back to not played
 *  (matchScores.ts's `wins`). A match held under no competition yet waits for the six-hourly read
 *  to name one. */
export async function sportmonksLiveMatches(ctx: QueryCtx, now: number): Promise<LiveMatch[]> {
  const on = new Set((await competitionsHeld(ctx)).filter((each) => each.on).map(({ competition }) => competition));
  const kickedOff = ctx.db
    .query("fixtures")
    .withIndex("by_kickoff", (q) => q.gt("kickoff", now - LIVE_WINDOW_MS).lte("kickoff", now));
  const found: LiveMatch[] = [];
  // Uncapped: matches kicked off within one window, at most a round's few in each competition.
  for await (const { code, kickoff, droppedAt, competition, gameweek } of kickedOff) {
    if (droppedAt !== undefined || kickoff === null || competition === undefined || !on.has(competition)) continue;
    if (!(await stillPlaying(ctx, code)) && (await statsWhole(ctx, code))) continue;
    found.push({ fixtureCode: code, kickoff, competition, gameweek });
  }
  return found;
}

/** Whether the match's players' stats are written at full time with every man who played sent: a
 *  match whose full-time write failed has no status row, so it is read, and written, again. */
async function statsWhole(ctx: QueryCtx, fixtureCode: number): Promise<boolean> {
  const status = await statusOf(ctx, fixtureCode);
  return status !== null && status.state !== "provisional";
}

export const live = internalQuery({
  args: { now: v.number() },
  returns: liveNow,
  handler: async (ctx, { now }) => ({
    matches: await sportmonksLiveMatches(ctx, now),
    sheets: (await dueSheetsAt(ctx, now)).map(({ fixtureCode }) => fixtureCode),
    liveScoresHeld: await anyLiveScores(ctx),
  }),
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
        let due: Infer<typeof liveNow>;
        try {
          due = await ctx.runQuery(internal.football.sportmonks.sportmonksLive.live, { now: ranAt });
        } catch (error: unknown) {
          // Before any competition is known, a failure is the tick's own, on no competition's row.
          const outcome = { ok: false as const, error: logFailure(SPORTMONKS_TICK_FAILED_LOG, error) };
          await ctx.runMutation(internal.football.sportmonks.sportmonksLive.recordTick, { ranAt, outcome });
          return null;
        }
        // Each competition with a match on is its own row: one the plan refuses fails alone.
        for (const competition of new Set(due.matches.map((match) => match.competition))) {
          const codes = due.matches.filter((match) => match.competition === competition).map(({ fixtureCode }) => fixtureCode);
          const { outcome, thresholdSteps, teamStats } = await tickCompetition(ctx, token, competition, codes, ranAt);
          await ctx.runMutation(internal.football.sportmonks.sportmonksLive.recordTick, { competition, ranAt, outcome });
          // The team stats and the threshold lines are the Premier League's alone. A tick that read none
          // of its matches leaves them no row, so they show late beside its failure rather than emailing
          // it twice (#824). A match read whose players' stats alone failed still has its team stats.
          const anyMatchRead = outcome.ok && outcome.matches.some((match) => match.ok);
          if (inPremierLeague({ competition })) {
            await recordSideMatches(ctx, ranAt, { teamStats }, false);
            if (anyMatchRead) await recordSideMatches(ctx, ranAt, { thresholdSteps }, true);
          }
        }
        await scoreLeagues(ctx, due);
        // After the live matches and apart from them: it never throws, and is on its own feed's row.
        await syncTeamSheets(ctx, token, ranAt, due.sheets);
        return due.matches.length > 0 || due.sheets.length > 0;
      }, FEED_SCHEDULES.sportmonksLive.every),
    );
  },
});

/** Every league's live gameweek scored once, from what this tick wrote, and its live rows cleared once
 *  no Premier League match is live (table/liveScores.ts, #2007): no league scores another
 *  competition's (S20.39), so a tick reading only those asks for nothing. */
async function scoreLeagues(ctx: ActionCtx, { matches, liveScoresHeld }: Infer<typeof liveNow>): Promise<void> {
  const gameweeks = new Set(matches.filter(inPremierLeague).flatMap(({ gameweek }) => (gameweek === null ? [] : [gameweek])));
  if (gameweeks.size > 0 || liveScoresHeld) await ctx.runMutation(internal.table.liveScores.scoreEveryLeague, { gameweeks: [...gameweeks] });
}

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
    const { outcome } = await tickCompetition(ctx, token, args.competition, codes, Date.now());
    if (!outcome.ok) throw new Error(outcome.error);
    return outcome.matches;
  },
});

/** One competition's live matches read, `MULTI_FIXTURES_MAX` to a call, and written, with how storing
 *  each one's threshold steps and team stats went (#522). The points of each match not read, or not written, stay as
 *  last read, marked delayed (spec/10 `S10.12`). */
async function tickCompetition(
  ctx: ActionCtx,
  token: string,
  competition: number,
  live: number[],
  ranAt: number,
): Promise<{ outcome: Infer<typeof sideRunFields.outcome> } & SideMatches> {
  const matches: MatchOutcome[] = [];
  const thresholdSteps: SideMatchOutcome[] = [];
  const teamStats: SideMatchOutcome[] = [];
  const stored = new Set<number>();
  let outcome: Infer<typeof sideRunFields.outcome>;
  try {
    for (let start = 0; start < live.length; start += MULTI_FIXTURES_MAX) {
      const codes = live.slice(start, start + MULTI_FIXTURES_MAX);
      const { data } = await getData<RawFixture[]>(liveFixturesUrl(codes), token);
      for (const fixtureCode of codes) {
        const written = await writeLiveMatch(ctx, competition, fixtureCode, data, ranAt);
        matches.push(written.outcome);
        if (written.stored) stored.add(fixtureCode);
        if (written.thresholdSteps !== null) thresholdSteps.push(written.thresholdSteps);
        if (written.teamStats !== null) teamStats.push(written.teamStats);
      }
    }
    outcome = { ok: true, matches };
  } catch (error: unknown) {
    outcome = { ok: false, error: logFailure(SPORTMONKS_TICK_FAILED_LOG, error) };
  }
  const written = new Set(matches.filter((match) => match.ok).map(({ fixtureCode }) => fixtureCode));
  const unwritten = live.filter((fixtureCode) => !written.has(fixtureCode));
  if (unwritten.length > 0) await delayLivePoints(ctx, unwritten, ranAt);
  // A match whose players' stats alone failed has its commentary, written before them.
  const unread = live.filter((fixtureCode) => !stored.has(fixtureCode));
  if (inPremierLeague({ competition })) await delayCommentary(ctx, unread, MATCH_NOT_READ, ranAt);
  return { outcome, thresholdSteps, teamStats };
}

/** Why a match's commentary is delayed when a tick couldn't read the match. */
export const MATCH_NOT_READ = `${SPORTMONKS}' read of the match failed`;

/** What one match's read did: its outcome on the row, whether the match itself was stored, whatever
 *  became of its players' stats, and how storing its team stats and its threshold steps went, each
 *  null where none were looked for. */
type MatchWritten = { outcome: MatchOutcome; stored: boolean; teamStats: SideMatchOutcome | null; thresholdSteps: SideMatchOutcome | null };

/** One match from a live read, written; a match the read left out, or one it couldn't map, is
 *  that match's failure on the row, and the rest go on. */
async function writeLiveMatch(ctx: ActionCtx, competition: number, fixtureCode: number, read: RawFixture[], readAt: number): Promise<MatchWritten> {
  let stored = false;
  let teamStats: SideMatchOutcome | null = null;
  try {
    const { score, records, teamStats: teamStatsRead } = await storeMatch(ctx, competition, fixtureCode, read, readAt);
    stored = true;
    teamStats = teamStatsRead;
    if (records === null) return { outcome: { fixtureCode, ok: true }, stored, teamStats, thresholdSteps: null };
    const thresholdSteps = await onPlayerStats(() => writePlayerStats(ctx, { competition, score, records: records(), readAt }));
    return { outcome: { fixtureCode, ok: true }, stored, teamStats, thresholdSteps };
  } catch (error: unknown) {
    return { outcome: { fixtureCode, ok: false, error: errorMessage(error) }, stored, teamStats, thresholdSteps: null };
  }
}

/** One match of a read, its score, lineups and events written; throws for one the read left out or
 *  that it couldn't map. `records` works out its men's stats, apart, for `onPlayerStats`: the score
 *  and lineups are written first, so a match whose stats can't be worked out still shows. A match
 *  Sportmonks calls abandoned or awarded is marked never played first (S05.6, S05.70), and `records`
 *  is null: nobody's stats in it count. One the admin took that mark off is over where it stopped, and
 *  its men have their stats again (S05.46), but no result, nor half-time's unless the second half
 *  began: whether a match cut short gives those is Craig's to say. `teamStats` is how storing its team stats
 *  went, null for another competition's than the Premier League. The live tick's and late stats' alike (sportmonksLateStats.ts). */
export async function storeMatch(
  ctx: ActionCtx,
  competition: number,
  fixtureCode: number,
  read: RawFixture[],
  readAt: number,
): Promise<{ score: ScoreRead; teamStats: SideMatchOutcome | null; records: (() => PlayerMatchRecord[]) | null }> {
  const raw = read.find((match) => match.id === fixtureCode);
  if (raw === undefined) throw new Error(`${SPORTMONKS} sent no match ${fixtureCode}`);
  const called = inPremierLeague({ competition }) ? calledNeverPlayed(raw.state_id) : null;
  const mark = called === null ? null : await ctx.runMutation(internal.match.abandonedMatches.calledByFeed, { fixtureCode, called });
  const match = mapSportmonksMatch(raw);
  const { men, events } = match;
  const kept = mark === "kept";
  const score = kept && called === "abandoned" ? scoreWhenStopped(match) : match.score;
  const ruledAssists = await ctx.runMutation(internal.football.sportmonks.sportmonksLive.writeMatch, {
    competition,
    score,
    men,
    events,
    ruledAssists: blankGoalAssists(match),
    commentary: match.comments.length > 0,
    readAt,
  });
  // The match page shows no other competition's (S20.39), so theirs aren't kept.
  let teamStats: SideMatchOutcome | null = null;
  if (inPremierLeague({ competition })) {
    // One not yet kicked off, or marked never played, keeps what it holds of both.
    const counts = mark !== "marked" && score.state !== "upcoming";
    await writeCommentary(ctx, match, { score, ruledAssists, counts, readAt });
    teamStats = counts ? await syncTeamStats(ctx, raw) : { fixtureCode, ok: true };
  }
  if (mark === "marked") return { score, teamStats, records: null };
  const records = () => {
    const { home, away } = sides(raw);
    return sportmonksPlayerStats({
      // As one still being played: no result, and an awarded score needn't be what its goals come to.
      score: kept ? { ...score, state: "live" } : score,
      homeTeamId: home,
      awayTeamId: away,
      halfTime: kept ? secondHalfStarted(raw.periods) : halfTimeReached(raw.state_id),
      men,
      events,
      ruledAssists,
    });
  };
  return { score, teamStats, records };
}

/** One match's commentary written from a read of it (`syncCommentary`: it never throws). One not yet
 *  kicked off, or marked never played, keeps the lines it holds. */
async function writeCommentary(
  ctx: ActionCtx,
  { events, comments, nameById }: SportmonksMatch,
  { score, ruledAssists, counts, readAt }: { score: ScoreRead; ruledAssists: RuledAssist[]; counts: boolean; readAt: number },
): Promise<void> {
  const { fixtureCode } = score;
  await syncCommentary(ctx, fixtureCode, readAt, async (clubs) => {
    if (!counts) return { lines: null, delayed: null };
    const said = commentLines(comments, nameById);
    if (said.unread.length > 0) console.warn(`match ${fixtureCode}'s commentary leaves out ${said.unread.length} lines worded a new way: ${said.unread.join(" | ")}`);
    // A read sent with no text commentary takes away none that is held (spec/10 `S10.12`).
    const lines = comments.length > 0 ? said.lines : heldCommentLines(await ctx.runQuery(internal.football.matchCommentary.linesHeldFor, { fixtureCode }));
    return sportmonksCommentaryRead({ events, comments: lines, score, clubs, nameById, ruledAssists });
  });
}

/** An abandoned match's score as its goals left it, over: it is read with none (sportmonksMatch.ts). An
 *  awarded one's stays as given, as the six-hourly read writes it and the table counts it. */
function scoreWhenStopped({ score, events }: SportmonksMatch): ScoreRead {
  const goals = goalsOf({ score: { ...score, state: "live" }, events });
  const scoredBy = (side: "home" | "away") => goals.filter((goal) => goal.side === side).length;
  return { ...score, state: "fullTime", homeGoals: scoredBy("home"), awayGoals: scoredBy("away") };
}

/** Works out and writes a match's players' stats, a failure saying it was theirs. */
export async function onPlayerStats<Written>(work: () => Promise<Written>): Promise<Written> {
  try {
    return await work();
  } catch (error: unknown) {
    throw new Error(`${PLAYER_STATS_FAILED}: ${errorMessage(error)}`);
  }
}

/** What a match's failure says, before the error, when its players' stats couldn't be worked out. */
export const PLAYER_STATS_FAILED = "players' stats";

/** One match's players' stats, written as the match goes: `upsertLive`'s until full time and
 *  `upsertMatch`'s from it on. Before kickoff nobody has played, though the lineups already name who
 *  starts, so nothing is written: a match Sportmonks has yet to start past its kickoff time, or one
 *  put off. Returns how storing the threshold steps a live read showed went, null where none were
 *  looked for. */
async function writePlayerStats(
  ctx: ActionCtx,
  { competition, score, records, readAt }: { competition: number; score: ScoreRead; records: PlayerMatchRecord[]; readAt: number },
): Promise<SideMatchOutcome | null> {
  if (score.state === "upcoming") return null;
  const { fixtureCode, minutes: minute } = score;
  const read = { fixtureCode, competition, readAt, records };
  if (score.state === "fullTime") {
    await ctx.runMutation(internal.stats.matchStats.upsertMatch, read);
    return null;
  }
  return (await ctx.runMutation(internal.stats.liveStats.upsertLive, { ...read, minute })).thresholdSteps;
}

/** One match's live read: its score, and its lineups, events and blank goals' ruled assists
 *  (spec/24) replaced whole, each man playing his first minute of its competition noted (#1421).
 *  What a read leaves as it was isn't written again only to move `readAt` on, which nothing reads
 *  (#2000). Returns the ruled assists as stored: `commentary` says whether the read had any, and one
 *  without it, which the rules can't go by, keeps each goal's last answer (spec/10 `S10.12`). A goal
 *  the men's own stats settle needs no commentary, and one they settled before stays so. */
export const writeMatch = internalMutation({
  args: {
    competition: v.number(),
    score: scoreRead,
    men: v.array(sportmonksLineupMan),
    events: v.array(sportmonksEvent),
    ruledAssists: v.array(ruledAssist),
    commentary: v.boolean(),
    readAt: v.number(),
  },
  returns: v.array(ruledAssist),
  handler: async (ctx, { competition, score, men, events, ruledAssists: ruledNow, commentary, readAt }) => {
    await upsertScore(ctx, { ...score, feed: "sportmonksLive", competition, readAt });
    const { fixtureCode } = score;
    const held = await ctx.db
      .query("sportmonksMatches")
      .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
      .unique();
    await noteFirstMinutes(ctx, fixtureCode, men, held?.men ?? [], readAt);
    const heldAssists = held?.ruledAssists ?? [];
    const ruledAssists = settledByStats({ events, men }, commentary ? ruledNow : ruledNow.map((now) => lastRuling(heldAssists, now)), heldAssists);
    const row = { fixtureCode, men, events, ruledAssists, readAt };
    if (held === null) await ctx.db.insert("sportmonksMatches", row);
    else if (!sameValue({ men: held.men, events: held.events, ruledAssists: held.ruledAssists }, { men, events, ruledAssists })) {
      await ctx.db.replace("sportmonksMatches", held._id, row);
    }
    return ruledAssists;
  },
});

/** A goal's ruling from a read with no commentary: the one last held for it, where there is one. */
function lastRuling(held: readonly RuledAssist[], now: RuledAssist): RuledAssist {
  return held.find((one) => one.eventId === now.eventId) ?? now;
}

export const recordTick = internalMutation({
  args: sportmonksTickFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("sportmonksLiveTicks", row);
    await afterRunLogged(ctx, "sportmonksLive", row, await competitionNamed(ctx, row.competition));
    return null;
  },
});
