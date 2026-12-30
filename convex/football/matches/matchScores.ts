import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, query, type ActionCtx, type MutationCtx, type QueryCtx } from "../../_generated/server";
import { clubRecord, scoreReader, scoreRead, type matchState, type scoreWrites } from "../../schema";
import { LIVE_WINDOW_MS } from "../feed/dueMatches";
import { byKickoff, gameweekFixtures } from "./fixtures";
import { callerEmail } from "../../shared/leagueAccess";
import { clubByCode, clubOf } from "../clubs/players";
import { inBatches } from "../../shared/syncRuns";
import { inTestGameweek } from "../../shared/testGameweeks";
import { MINUTE_MS } from "../../shared/time";
import type { ScoreRead, ScoreReads } from "./scoreReads";

// Each match's score and clock, stored (#49, #50; spec/18), for every competition read, each row
// naming its own (S20.39). Sportmonks' six-hourly read writes every match of a season and its live
// tick each match being played (football/feed/). The newest read wins, with one exception: one of
// the two never moves a match back a state (full time to live, say) that the other moved it on to, since one
// lagging a minute behind would otherwise flicker it. Each may move its own back: a match
// abandoned and reset.
// Not a field on `fixtures`: a fixture row is the six-hourly read's record, rewritten whole.

type ScoreReader = Infer<typeof scoreReader>;
type ScoreWrites = Infer<typeof scoreWrites>;

/** How far on each state is; a half-time is no further on than play. */
type State = Infer<typeof matchState>;

/** The states of a match being played; the matchup sends which, to say "HT" (#781). */
export const playingState = v.union(v.literal("live"), v.literal("halfTime"));
export type PlayingState = Infer<typeof playingState>;
const PLAYING_STATES: ReadonlySet<State> = new Set(playingState.members.map(({ value }) => value));
/** Whether a match in `state` is being played. */
export const isPlaying = (state: State): state is PlayingState => PLAYING_STATES.has(state);

const STATE_ORDER: Record<State, number> = { upcoming: 0, live: 1, halfTime: 1, fullTime: 2 };

/** Where a score came from: which read gave it, the competition it read and when. */
type ReadFrom = { readBy: ScoreReader; competition: number; readAt: number };

/** One read's scores written in batches of `BATCH_SIZE`, and its problems kept for the run row. */
export async function writeScores(ctx: ActionCtx, from: ReadFrom, { reads, problems }: ScoreReads): Promise<ScoreWrites> {
  let written = 0;
  for (const batch of inBatches(reads)) {
    written += await ctx.runMutation(internal.football.matches.matchScores.upsertScores, { ...from, reads: batch });
  }
  return { received: reads.length + problems.length, written, problems };
}

/** Each read written over the match's held score where it wins; returns how many rows it wrote. A
 *  read that changes nothing held is not written. */
export const upsertScores = internalMutation({
  args: { readBy: scoreReader, competition: v.number(), readAt: v.number(), reads: v.array(scoreRead) },
  returns: v.number(),
  handler: async (ctx, { reads, ...from }): Promise<number> => {
    const written = await Promise.all(reads.map((read) => upsertScore(ctx, { ...read, ...from })));
    return written.filter(Boolean).length;
  },
});

type SentScore = ScoreRead & ReadFrom;

/** The match's newest score, or null until a read has given one. */
export function scoreOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchScores"> | null> {
  return ctx.db
    .query("matchScores")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** Whether the match's held score is one still being played. */
export async function stillPlaying(ctx: QueryCtx, fixtureCode: number): Promise<boolean> {
  const score = await scoreOf(ctx, fixtureCode);
  return score !== null && isPlaying(score.state);
}

/** One of the feed's reads over the match's held score (`writeScore`); false when it changed nothing,
 *  as in a gameweek test mode has finished, which no real score reaches (S20.47). */
export async function upsertScore(ctx: MutationCtx, read: SentScore): Promise<boolean> {
  return (await inTestGameweek(ctx, read.fixtureCode)) ? false : await writeScore(ctx, read);
}

/** One read over the match's held score, by the rule above; false when it changed nothing. A match
 *  being played keeps its held minute when the read has none, as Sportmonks' six-hourly read, asking
 *  for no periods, never has (#1546). */
export async function writeScore(ctx: MutationCtx, read: SentScore): Promise<boolean> {
  const held = await scoreOf(ctx, read.fixtureCode);
  if (held === null) {
    const seenEnding = read.state === "fullTime" && (await longOverBy(ctx, read.fixtureCode, read.readAt)) === null;
    await ctx.db.insert("matchScores", { ...read, fullTimeAt: seenEnding ? read.readAt : undefined });
    return true;
  }
  if (!wins(read, held)) return false;
  const keepsMinute = read.minutes === null && isPlaying(read.state) && isPlaying(held.state);
  const sent = keepsMinute ? { ...read, minutes: held.minutes, stoppage: held.stoppage } : read;
  if (sameScore(sent, held)) return false;
  // Its stoppage time named, as a patch keeps a field it isn't given: the first half's ends with it.
  await ctx.db.patch("matchScores", held._id, { ...sent, stoppage: sent.stoppage, fullTimeAt: fullTimeAt(sent, held) });
  return true;
}

/** The match's held score put back to one not yet played, whichever read wrote it: it is to be
 *  replayed (match/abandonedMatches.ts, S05.7), and `wins` keeps the other read from moving it back. */
export async function resetScore(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  const held = await scoreOf(ctx, fixtureCode);
  if (held === null) return;
  await ctx.db.patch("matchScores", held._id, { state: "upcoming", homeGoals: null, awayGoals: null, minutes: null, stoppage: undefined, fullTimeAt: undefined });
}

/** Ninety minutes and a fifteen-minute half-time: no match reaches full time sooner after kickoff. */
export const EARLIEST_FULL_TIME_MS = 105 * MINUTE_MS;

/** Whether a read at `readAt` is too soon after the match's kickoff for it to be at full time: one
 *  saying so is wrong, and the match is still being played (#4825). */
export async function tooSoonForFullTime(ctx: QueryCtx, fixtureCode: number, readAt: number): Promise<boolean> {
  const kickoff = await kickoffOf(ctx, fixtureCode);
  return kickoff !== null && readAt < kickoff + EARLIEST_FULL_TIME_MS;
}

/** The match's kickoff, null with none. Of any competition, where football/matches/fixtures.ts's
 *  reads are the Premier League's alone. */
async function kickoffOf(ctx: QueryCtx, fixtureCode: number): Promise<number | null> {
  const match = await ctx.db
    .query("fixtures")
    .withIndex("by_code", (q) => q.eq("code", fixtureCode))
    .unique();
  return match?.kickoff ?? null;
}

/** When a match that kicked off longer before the read than one is polled for had ended by, at the
 *  latest; null for any other. First read at full time then, as a season's first load reads every
 *  match played, the read says nothing of when it ended, and a gameweek long over would seem to
 *  have ended at the load (S20.39), and its matches' windows to have just begun (matchStats.ts). */
export async function longOverBy(ctx: QueryCtx, fixtureCode: number, readAt: number): Promise<number | null> {
  const kickoff = await kickoffOf(ctx, fixtureCode);
  return kickoff !== null && kickoff < readAt - LIVE_WINDOW_MS ? kickoff + LIVE_WINDOW_MS : null;
}

/** When the match was first read at full time, the read `sent` written over `held`: kept while it
 *  stays there, and gone once a read moves it back (#1470). Pure. */
function fullTimeAt(sent: SentScore, held: Doc<"matchScores">): number | undefined {
  if (sent.state !== "fullTime") return undefined;
  return held.state === "fullTime" ? held.fullTimeAt : sent.readAt;
}

/** The read is no older than the held one, and does not move the other read's state back. */
function wins(sent: SentScore, held: Doc<"matchScores">): boolean {
  if (sent.readAt < held.readAt) return false;
  return sent.readBy === held.readBy || STATE_ORDER[sent.state] >= STATE_ORDER[held.state];
}

function sameScore(sent: ScoreRead, held: ScoreRead): boolean {
  return (
    sent.state === held.state &&
    sent.homeGoals === held.homeGoals &&
    sent.awayGoals === held.awayGoals &&
    sent.minutes === held.minutes &&
    sent.stoppage === held.stoppage
  );
}

const gameweekMatch = v.object({
  fixtureCode: v.number(),
  /** Null while the match has no kickoff time. */
  kickoff: v.union(v.number(), v.null()),
  home: clubRecord,
  away: clubRecord,
  /** Null until a read has given its score. */
  score: v.union(scoreRead.omit("fixtureCode"), v.null()),
});

/** A gameweek's matches the feed still sends, in kickoff order (those with no time last), each with
 *  its clubs and its newest score, for anyone signed in. */
export const ofGameweek = query({
  args: { gameweek: v.number() },
  returns: v.array(gameweekMatch),
  handler: async (ctx, { gameweek }) => {
    await callerEmail(ctx);
    const fixtures = await gameweekFixtures(ctx, gameweek, "they would be cut short");
    const inOrder = byKickoff(fixtures);
    return Promise.all(
      inOrder.map(async ({ code, kickoff, homeClubCode, awayClubCode }) => {
        const held = await scoreOf(ctx, code);
        return {
          fixtureCode: code,
          kickoff,
          home: clubOf(await clubByCode(ctx, homeClubCode)),
          away: clubOf(await clubByCode(ctx, awayClubCode)),
          score: held === null ? null : scoreOnly(held),
        };
      }),
    );
  },
});

/** The held row less which read gave it, when, its competition and Convex's own fields: as a screen shows it. */
export function scoreOnly({ _id, _creationTime, fixtureCode, readBy, readAt, fullTimeAt, competition, ...score }: Doc<"matchScores">) {
  return score;
}

