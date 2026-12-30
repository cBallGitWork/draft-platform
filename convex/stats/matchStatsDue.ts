import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalQuery, type MutationCtx, type QueryCtx } from "../_generated/server";
import { matchStatsState } from "../schema";
import { competitionOnly } from "../shared/competitions";
import { EARLIEST_FULL_TIME_MS, stillPlaying } from "../football/matches/matchScores";
import { DAY_MS, HOUR_MS, seasonStartAt, WEEK_MS } from "../shared/time";
import { CURRENT_FIXTURES_MOST, currentFixtures, fixtureByCode } from "../football/matches/fixtures";
import { takeAllOrThrow } from "../shared/cappedRead";
import { dueMatch, type DueMatch } from "../football/feed/dueMatches";
import { rescoreEveryLive } from "../shared/liveRescore";
import { inOneOf, testGameweeksHeld } from "../shared/testGameweeks";
import { triedOf, unseenFromOf } from "./matchStats";
import { isAbandoned, statusOf } from "./matchRecordReads";
import { dropThresholdSteps } from "../matchup/thresholdSteps";

// Issue #27, split from matchStats.ts: which held matches a late-stats run reads now (#199), a
// competition at a time (S20.39; football/feed/sportmonksLateStats.ts).

type State = Infer<typeof matchStatsState>;

/** How long a locked match is still read, to catch a late correction for the feeds page, and how
 *  often: six hours (Craig, 13 Nov 2026, #2002, the Convex quota; it was a day), hourly Claude's
 *  choice, and no late correction has been recorded to size either. */
export const LATE_CORRECTION_WATCH_MS = 6 * HOUR_MS;
export const LATE_READ_EVERY_MS = HOUR_MS;
/** Matches per run: a gameweek's worth, so a first run behind many keeps inside an action's time. */
export const MATCHES_PER_RUN = 10;

/** How far before a run the next one reads the fixtures again for a match with no status row: a
 *  kickoff the football sync learns late (it reads every six hours) can land before the last run,
 *  and a week covers that sync being down for days. Claude's choice, not yet Craig's (#199). */
export const UNSEEN_LOOKBACK_MS = WEEK_MS;
/** How far the kickoff to read from must have moved before a run with nothing due stores it: such
 *  a run writes nothing else (#2002), so storing it every 10 minutes would be a write each run for
 *  ten minutes' fewer fixtures read. A day costs at most a day's more read. Claude's choice. */
export const UNSEEN_MOVE_STEP_MS = DAY_MS;
/** The most status rows read in one state at once: a season's matches, with room. More throws,
 *  never a silent cut. */
const STATUS_ROWS_MOST = CURRENT_FIXTURES_MOST;

/** What `due` found: the matches to read now, the kickoff `record` stores for the next run to
 *  read the fixtures from, and whether it has moved `UNSEEN_MOVE_STEP_MS` past the stored one, so
 *  a run with nothing due stores it too. */
const dueRead = v.object({ matches: v.array(dueMatch), unseenFrom: v.number(), unseenMoved: v.boolean() });

/** `competition`'s held matches to read now: each past full time and not locked, or locked within the watch
 *  and not read for an hour. Those never tried come first, then the least lately tried, oldest
 *  kickoff first among equals, so a run's worth that fail, wait or stay provisional every run
 *  cannot keep a newer match from being read. It reads only what can still be due (#199): this
 *  season's status rows not locked, however old; those locked within the watch; and the fixtures
 *  from the stored kickoff on, for a match not yet read at full time. A match marked abandoned is
 *  read only while its held score is still being played, which the live tick, stopping at its
 *  window, may have left it: its stats stay unwritten, but its score must end (`S05.7`). None in a
 *  gameweek test mode has finished is read (spec/20 S20.47). */
export const due = internalQuery({
  args: { now: v.number(), competition: v.number() },
  returns: dueRead,
  handler: async (ctx, { now, competition }) => {
    const fullTimeBy = now - EARLIEST_FULL_TIME_MS;
    const candidates = new Map<number, Doc<"fixtures">>();
    for (const fixtureCode of [...(await statusesDue(ctx, now, competition)).map((status) => status.fixtureCode), ...(await abandonedPlaying(ctx))]) {
      // Only the current season's (#214): a dropped match is passed over.
      const fixture = await fixtureByCode(ctx, fixtureCode, competition);
      if (fixture !== null && fixture.droppedAt === undefined) candidates.set(fixtureCode, fixture);
    }
    // The next run reads from the oldest kickoff here with no status row, or a lookback ago.
    let unseenFrom = now - UNSEEN_LOOKBACK_MS;
    const stored = await storedUnseenFrom(ctx, competition);
    for (const fixture of await currentFixtures(ctx, fullTimeBy, stored, competition)) {
      if (fixture.kickoff === null || (await statusOf(ctx, fixture.code)) !== null) continue;
      unseenFrom = Math.min(unseenFrom, fixture.kickoff);
      candidates.set(fixture.code, fixture);
    }
    const found: (DueMatch & { kickoff: number; triedAt: number })[] = [];
    const testPlayed = await testGameweeksHeld(ctx);
    for (const match of candidates.values()) {
      const { code, gameweek, kickoff } = match;
      if (gameweek === null || kickoff === null || kickoff > fullTimeBy || inOneOf(testPlayed, match)) continue;
      // A match marked abandoned counts as never played: nothing is read for it once its score ends (#904).
      if ((await isAbandoned(ctx, code)) && !(await stillPlaying(ctx, code))) continue;
      const triedAt = (await triedOf(ctx, code))?.triedAt ?? Number.NEGATIVE_INFINITY;
      found.push({ fixtureCode: code, gameweek, kickoff, triedAt });
    }
    const matches = found
      .sort((a, b) => a.triedAt - b.triedAt || a.kickoff - b.kickoff)
      .slice(0, MATCHES_PER_RUN)
      .map(({ fixtureCode, gameweek }) => ({ fixtureCode, gameweek }));
    return { matches, unseenFrom, unseenMoved: stored === undefined || unseenFrom - stored >= UNSEEN_MOVE_STEP_MS };
  },
});

/** The matches marked abandoned whose held score is still being played, of any competition.
 *  Uncapped: a few marks a season. */
async function abandonedPlaying(ctx: QueryCtx): Promise<number[]> {
  const playing: number[] = [];
  for await (const { fixtureCode } of ctx.db.query("abandonedMatches")) if (await stillPlaying(ctx, fixtureCode)) playing.push(fixtureCode);
  return playing;
}

/** `competition`'s status rows that can be due: provisional or complete since the season began, and locked
 *  within the watch and not read for an hour. */
async function statusesDue(ctx: QueryCtx, now: number, competition: number): Promise<Doc<"matchStatsStatus">[]> {
  const seasonStart = seasonStartAt(now);
  const ofCompetition = competitionOnly(competition);
  const tooMany = (state: State) => `More than ${STATUS_ROWS_MOST} matches are held ${state}, so they would be cut short`;
  const unlocked = (state: Exclude<State, "locked">) =>
    takeAllOrThrow(
      ctx.db.query("matchStatsStatus").withIndex("by_state_and_fullTimeAt", (q) => q.eq("state", state).gte("fullTimeAt", seasonStart)).filter(ofCompetition),
      STATUS_ROWS_MOST,
      tooMany(state),
    );
  const watched = await takeAllOrThrow(
    ctx.db
      .query("matchStatsStatus")
      .withIndex("by_state_and_lockedAt", (q) => q.eq("state", "locked").gt("lockedAt", now - LATE_CORRECTION_WATCH_MS))
      .filter(ofCompetition),
    STATUS_ROWS_MOST,
    tooMany("locked"),
  );
  return [
    ...(await unlocked("provisional")),
    ...(await unlocked("complete")),
    ...watched.filter((status) => now - status.lastReadAt >= LATE_READ_EVERY_MS),
  ];
}

/** The kickoff the last run that read `competition` said to read its fixtures from; none before the first. */
async function storedUnseenFrom(ctx: QueryCtx, competition: number): Promise<number | undefined> {
  return (await unseenFromOf(ctx, competition))?.kickoff;
}

/** A match held at full time but not yet locked, that a later live read says is still being played:
 *  that full time was wrong, so its status row goes and its lock with it (`lockIfDue` finds none).
 *  Each live tick writes its men's stats again, their records taken back out of the season totals,
 *  and its full time is the read that sees it (#4825). One locked stays locked, as one marked
 *  abandoned is held. */
export async function playingAgain(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  const status = await statusOf(ctx, fixtureCode);
  if (status === null || status.state === "locked" || !(await stillPlaying(ctx, fixtureCode))) return;
  await ctx.db.delete("matchStatsStatus", status._id);
  await rescoreEveryLive(ctx);
}

/** A match whose abandoned mark is taken back (match/abandonedMatches.ts, #904): provisional and
 *  never read, so the next run reads it whatever its last read was, and the live scores move with it.
 *  One still being played has no status, as before the mark, so each live tick writes its men's stats
 *  and its full time is the read that sees it (S05.46, #4134). The mark took its records, so its
 *  points steps go too: each man's next step is measured from nothing, and one kept would give the
 *  same movement a second line (#4308). One over whose mark went on `beforeFullTime` loses its steps
 *  too: they are the live reads' up to the mark, and the read after it, finding nobody held, takes
 *  none of them back (#4406). One marked after full time keeps them: they are the whole match's. */
export async function reopenForRead(ctx: MutationCtx, fixtureCode: number, beforeFullTime: boolean): Promise<void> {
  const status = await statusOf(ctx, fixtureCode);
  if (status !== null && (await stillPlaying(ctx, fixtureCode))) {
    await ctx.db.delete("matchStatsStatus", status._id);
    await dropThresholdSteps(ctx, fixtureCode);
  } else if (status !== null) {
    await ctx.db.patch("matchStatsStatus", status._id, { state: "provisional", completeAt: undefined, lockedAt: undefined, lastReadAt: 0 });
    if (beforeFullTime) await dropThresholdSteps(ctx, fixtureCode);
  }
  await rescoreEveryLive(ctx);
}
