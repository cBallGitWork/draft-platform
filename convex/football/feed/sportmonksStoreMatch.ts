import { internal } from "../../_generated/api";
import type { ActionCtx } from "../../_generated/server";
import { errorMessage } from "../../shared/errors";
import { inPremierLeague } from "../../shared/competitions";
import type { SideMatchOutcome } from "../../admin/sideRuns";
import type { PlayerMatchRecord } from "../../stats/matchRecords";
import { kickoffOf, sides } from "./sportmonks";
import { calledNeverPlayed, mapSportmonksMatch, unknownMen, type SportmonksMatch } from "./sportmonksMatch";
import { blankGoalAssists, type RuledAssist } from "./sportmonksAssists";
import { saidAroundGoals } from "./sportmonksDubiousGoals";
import { goalsOf, goalsRead } from "./sportmonksGoals";
import { cardsInEvents, halfTimeReached, secondHalfStarted, sportmonksPlayerStats } from "./sportmonksPlayerStats";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { syncCommentary } from "../matches/matchCommentary";
import type { ScoreRead } from "../matches/scoreReads";
import { commentLines, heldCommentLines } from "./sportmonksCommentLines";
import { sportmonksCommentaryRead } from "./sportmonksCommentary";
import { syncTeamStats } from "./sportmonksTeamStats";

// One match of a Sportmonks read stored, and its players' stats written: the live tick's
// (sportmonksLive.ts), late stats' (sportmonksLateStats.ts) and the reload's (sportmonksReload.ts) alike.

/** One match of a read, its score, lineups and events written; throws for one the read left out or
 *  that it couldn't map. `records` works out its men's stats, apart, for `onPlayerStats`: the score
 *  and lineups are written first, so a match whose stats can't be worked out still shows. A match
 *  Sportmonks calls abandoned or awarded is marked never played first (S05.6, S05.70), and `records`
 *  is null: nobody's stats in it count. One the admin took that mark off is over where it stopped, and
 *  its men have their stats again (S05.46), but no result, nor half-time's unless the second half
 *  began: whether a match cut short gives those is Craig's to say. `goalsShort`, once `records` has
 *  worked, says why the goals Sportmonks sent fall short of the final score, null where they don't
 *  (#4446). `teamStats` is how storing its team stats went, null for another competition's than the Premier League. */
export async function storeMatch(
  ctx: ActionCtx,
  competition: number,
  fixtureCode: number,
  read: RawFixture[],
  readAt: number,
): Promise<{ score: ScoreRead; teamStats: SideMatchOutcome | null; records: (() => PlayerMatchRecord[]) | null; goalsShort: () => string | null }> {
  const raw = read.find((match) => match.id === fixtureCode);
  if (raw === undefined) throw new Error(`${SPORTMONKS} sent no match ${fixtureCode}`);
  const called = inPremierLeague({ competition }) ? calledNeverPlayed(raw.state_id) : null;
  const mark = called === null ? null : await ctx.runMutation(internal.match.abandonedMatches.calledByFeed, { fixtureCode, called });
  const match = mapSportmonksMatch(raw);
  const unknown = unknownMen(raw);
  if (unknown !== null) console.warn(unknown);
  const { men, events } = match;
  const kept = mark === "kept";
  const sent = kept && called === "abandoned" ? scoreWhenStopped(match) : match.score;
  const { ruledAssists, state } = await ctx.runMutation(internal.football.feed.sportmonksLive.writeMatch, {
    competition,
    score: sent,
    neverPlayed: called !== null,
    men,
    events,
    ruledAssists: blankGoalAssists(match),
    commentary: match.comments.length > 0,
    said: saidAroundGoals(match),
    readAt,
  });
  // A full time read too soon is not believed, nor its state's half-time (#4825).
  const score = { ...sent, state };
  const tooSoon = state !== sent.state;
  // The match page shows no other competition's (S20.39), so theirs aren't kept.
  let teamStats: SideMatchOutcome | null = null;
  if (inPremierLeague({ competition })) {
    // One not yet kicked off, or marked never played, keeps what it holds of both.
    const counts = mark !== "marked" && score.state !== "upcoming";
    await writeCommentary(ctx, match, { score, ruledAssists, counts, readAt });
    teamStats = counts ? await syncTeamStats(ctx, raw) : { fixtureCode, ok: true };
  }
  // As one still being played: no result, and an awarded score needn't be what its goals come to.
  const readScore: ScoreRead = kept ? { ...score, state: "live" } : score;
  const goalsShort = () => goalsRead({ score: readScore, events }).short;
  if (mark === "marked") return { score, teamStats, records: null, goalsShort };
  // At full time a man held as played whom the lineups no longer name has his stats worked out too (S07.16).
  const unnamed =
    !kept && score.state === "fullTime"
      ? await ctx.runQuery(internal.stats.matchStats.unnamedPlayed, { fixtureCode, named: men.map(({ playerId }) => playerId) })
      : [];
  const records = () => {
    const { home, away } = sides(raw);
    return sportmonksPlayerStats({
      score: readScore,
      homeTeamId: home,
      awayTeamId: away,
      halfTime: kept || tooSoon ? secondHalfStarted(raw.periods) : halfTimeReached(raw.state_id),
      men,
      events,
      ruledAssists,
      cardsFromEvents: cardsInEvents(kickoffOf(raw)),
      unnamed,
    });
  };
  return { score, teamStats, records, goalsShort };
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
    const lines = comments.length > 0 ? said.lines : heldCommentLines(await ctx.runQuery(internal.football.matches.matchCommentary.linesHeldFor, { fixtureCode }));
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

/** Works out and writes a match's players' stats, a failure saying it was theirs, its cause kept. */
export async function onPlayerStats<Written>(work: () => Promise<Written>): Promise<Written> {
  try {
    return await work();
  } catch (error: unknown) {
    throw new Error(`${PLAYER_STATS_FAILED}: ${errorMessage(error)}`, { cause: error });
  }
}

/** What a match's failure says, before the error, when its players' stats couldn't be worked out. */
export const PLAYER_STATS_FAILED = "players' stats";

/** One match's players' stats, written as the match goes: `upsertLive`'s until full time and
 *  `upsertMatch`'s from it on. Before kickoff nobody has played, though the lineups already name who
 *  starts, so nothing is written: a match Sportmonks has yet to start past its kickoff time, or one
 *  put off. `goalsShort` says its goals fall short of its final score (#4446). Returns how storing the
 *  threshold steps a live read showed went, null where none were looked for. */
export async function writePlayerStats(
  ctx: ActionCtx,
  { competition, score, records, goalsShort, readAt }: { competition: number; score: ScoreRead; records: PlayerMatchRecord[]; goalsShort: boolean; readAt: number },
): Promise<SideMatchOutcome | null> {
  if (score.state === "upcoming") return null;
  const { fixtureCode, minutes: minute } = score;
  const read = { fixtureCode, competition, readAt, records };
  if (score.state === "fullTime") {
    await ctx.runMutation(internal.stats.matchStats.upsertMatch, { ...read, goalsShort });
    return null;
  }
  return (await ctx.runMutation(internal.stats.liveStats.upsertLive, { ...read, minute })).thresholdSteps;
}
