import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { asHeld, hasArrived, isMatchComplete, statChanges, withCutOffHeld, type PlayerMatchRecord, type StatChange } from "./matchRecords";
import { matchStatsState, matchStatsSyncFields, playerMatchRecord } from "../schema";
import { latestRuns } from "../shared/syncRuns";
import { afterRunLogged } from "../admin/feedStatuses";
import { countedStats, moveSeasonTotals, seasonOfMatch, type RecordChange } from "./seasonStats";
import { repriceChanged } from "./seasonPointsQueue";
import { rebuildTotalsIfNoneKept } from "./seasonRebuilds";
import { playerByCode } from "../shared/players";
import { closeWaiting, goalsCloseAt, lockAtOf, windowEndsAt } from "./dubiousGoalRows";
import { askToStoreFinal } from "./gameweekFinals";
import { isAbandoned, matchRecordsOf, statusOf } from "./matchRecordReads";
import { readOnce } from "../shared/readOnce";
import { rescoreEveryLive } from "../shared/liveRescore";
import { inTestGameweek } from "../shared/testGameweeks";
import { inPremierLeague, PREMIER_LEAGUE } from "../shared/competitions";
import { longOverBy } from "../football/matchScores";
import { delayPoints, livePrintsOf, sameRecord, undelayPoints } from "./livePrints";

// Issue #27: the stored side of match stats. Sportmonks' live tick and late stats
// (football/sportmonks/) hand each match's records to `upsertMatch`; `lock` closes the window; each late-stats run is a row in matchStatsSyncs.

type State = Infer<typeof matchStatsState>;
/** What writing one match's records did: upsertMatch's, and upsertLive's before full time. Stored as schema/matchStats.ts's matchSyncOutcome. */
export const matchWrites = v.object({
  state: matchStatsState,
  inserted: v.number(),
  updated: v.number(),
  changed: v.array(v.number()),
  lateCorrections: v.number(),
});

/** One match's records as read at `readAt`, a match at full time. Before the lock each record is
 *  written as sent, so a correction updates it and a stat taken away is gone (read as 0); the match
 *  is complete once every record is whole, and its lock is scheduled then. After the lock nothing
 *  is written but the changes, for the feeds page, and a whole record filling a held one's gap.
 *  A man who played whom the read has no stats for, or no longer names, keeps his last read, held,
 *  and the match stays provisional with its points delayed (`S07.13`, `S10.12`); one it no longer
 *  names who never played loses his record.
 *  A read older than the last one written writes nothing, as matchScores.ts's `wins` refuses an
 *  older score: a slow read never undoes a newer one, a live one included (#2042, spec/10 `S10.12`).
 *  A match first read long after it was played had its window then, not from this read, so one whose
 *  records are all sent locks at once (S20.39).
 *  A match marked abandoned is written nothing: it counts as never played (#904, S05.7).
 *  In a gameweek test mode has finished only its own writes, `inTestMode`, count (spec/20 S20.47).
 *  A match of another competition than the Premier League has its records and its place in the
 *  window written and nothing else: no league scores it yet, and season totals, points and stars
 *  are the Premier League's alone (S20.39).
 *  `loading`, a season's load by hand (football/sportmonks/sportmonksReload.ts), says the match is
 *  long over: once whole it locks here, at the moment its window closed and not at the load, any
 *  dubious goal of it as the rules picked it, no admin having been there to ask, and
 *  nothing follows from it, no total of a man held moved, no league, star or live score asked for: the
 *  load's end puts the season right in one go. */
export const upsertMatch = internalMutation({
  args: { fixtureCode: v.number(), competition: v.number(), readAt: v.number(), records: v.array(playerMatchRecord), loading: v.optional(v.boolean()), inTestMode: v.optional(v.boolean()) },
  returns: matchWrites,
  handler: async (ctx, { fixtureCode, competition, readAt, records: sent, loading = false, inTestMode = false }) => {
    const status = await statusOf(ctx, fixtureCode);
    const prints = await livePrintsOf(ctx, fixtureCode);
    const older = status === null ? prints?.readAt !== undefined && readAt < prints.readAt : readAt < status.lastReadAt;
    const unwritten = older || (status !== null && (await isAbandoned(ctx, fixtureCode))) || (!inTestMode && (await inTestGameweek(ctx, fixtureCode)));
    if (unwritten) return { state: status?.state ?? "provisional", inserted: 0, updated: 0, changed: [], lateCorrections: 0 };
    const held = new Map((await matchRecordsOf(ctx, fixtureCode, "its records' write")).map((row) => [row.playerCode, row]));
    if (status?.state === "locked") {
      await ctx.db.patch("matchStatsStatus", status._id, { lastReadAt: readAt });
      // A man held not whole after the lock whose whole record arrives now fills the feed's gap:
      // written, and his gameweek asked to store (#805), one whose stats were worked out (S07.16) too: points
      // stored final stay as they are. A guard: a match locks only with every man sent or worked out.
      const fillsGap = (record: PlayerMatchRecord) => {
        const row = held.get(record.playerCode);
        return row !== undefined && !hasArrived(row) && hasArrived(record);
      };
      const filled = sent.filter(fillsGap);
      const lateCorrections = await recordLateCorrections(ctx, sent.filter((record) => !fillsGap(record)), held, readAt);
      if (filled.length === 0) return { state: status.state, inserted: 0, updated: 0, changed: [], lateCorrections };
      const writes = await writeRecords(ctx, { competition, records: filled, held, state: status.state });
      if (inPremierLeague({ competition })) await askToStoreFinal(ctx, fixtureCode, { onlyIfGameweekFinal: false });
      return { state: status.state, ...writes, lateCorrections };
    }
    // A match read live until now is counted nowhere yet (#2006): its compact row goes, so a
    // totals rebuild from here counts it, and every record it holds is counted below.
    if (prints !== null) await ctx.db.delete("liveMatchPrints", prints._id);
    const counted = prints === null ? held : new Map<number, Doc<"playerMatchStats">>();
    const read = withCutOffHeld(sent, held);
    const named = new Set(sent.map(({ playerCode }) => playerCode));
    const leftOut = [...held.values()].filter(({ playerCode }) => !named.has(playerCode));
    const missing = leftOut.filter((row) => row.played === true);
    const records = [...read.records, ...missing.map(asHeld)];
    const cutOff = read.cutOff || missing.length > 0;
    const complete = !cutOff && isMatchComplete(records);
    // Short only of men whose stats were worked out, it stays provisional and locks when the dubious
    // goals close; Sportmonks' own figures coming first make it complete, to lock as S07.2 says (S07.16).
    const workedOut = !complete && missing.length === 0 && isMatchComplete(records, { workedOut: true });
    if (cutOff && !workedOut) await delayPoints(ctx, fixtureCode, readAt);
    else await undelayPoints(ctx, fixtureCode);
    const firstFound = status === null || loading ? ((await longOverBy(ctx, fixtureCode, readAt)) ?? readAt) : readAt;
    const fullTimeAt = status?.fullTimeAt ?? firstFound;
    const completeAt = complete ? (status?.completeAt ?? firstFound) : undefined;
    const timedFrom = completeAt ?? (workedOut ? fullTimeAt : undefined);
    const windowEnds = timedFrom === undefined ? undefined : await windowEndsAt(ctx, { fullTimeAt, completeAt: timedFrom });
    const lockAt = windowEnds !== undefined && workedOut ? Math.max(windowEnds, await goalsCloseAt(ctx, { fullTimeAt })) : windowEnds;
    const locksNow = loading && lockAt !== undefined && lockAt <= readAt;
    const state: State = locksNow ? "locked" : complete ? "complete" : "provisional";
    const fields = { fixtureCode, competition, state, fullTimeAt, completeAt, workedOut: workedOut ? (true as const) : undefined, lastReadAt: readAt, ...(locksNow && { lockedAt: lockAt }) };
    if (status === null) await ctx.db.insert("matchStatsStatus", fields);
    else await ctx.db.patch("matchStatsStatus", status._id, fields);
    if (locksNow) await closeWaiting(ctx, fixtureCode);
    // The lock puts itself off while a dubious goal waits. One already lockable has it scheduled, unless
    // the job was lost or its last such goal has just gone: past its time, it is asked for again (S24.22).
    if (timedFrom !== undefined && lockAt !== undefined && !locksNow) {
      const scheduled = status !== null && lockable(status) && (status.state === "complete") === complete;
      const overdue = scheduled && (await lockAtOf(ctx, { fixtureCode, fullTimeAt, completeAt: timedFrom, workedOut: fields.workedOut })) <= readAt;
      if (!scheduled || overdue) await ctx.scheduler.runAt(lockAt, internal.stats.matchStats.lock, { fixtureCode });
    }
    const gone = leftOut.filter((row) => row.played !== true);
    const writes = await writeRecords(ctx, { competition, records, held, state, counted, gone, loading });
    if (loading) return { state, ...writes, lateCorrections: 0 };
    // A correction or full time between live ticks moves the live scores (table/liveScores.ts).
    if (inPremierLeague({ competition }) && (writes.changed.length > 0 || status?.state !== state)) await rescoreEveryLive(ctx);
    return { state, ...writes, lateCorrections: 0 };
  },
});

/** Locks a complete match once its window has passed, reading the window again in case the admin
 *  changed it or a dubious goal waits for him (`S24.22`), and, its gameweek's last to lock, asks every
 *  league to store the scores it made final; too early, it reschedules itself. A match provisional again has its lock scheduled anew when it
 *  is next complete, and one already locked stays as it is. */
export const lock = internalMutation({
  // `now` is passed only by test mode, to lock as if the window had passed (../e2e/matchSteps.ts).
  args: { fixtureCode: v.number(), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, now = Date.now() }) => {
    const lockAt = await lockIfDue(ctx, fixtureCode, now);
    if (lockAt !== null) await ctx.scheduler.runAt(lockAt, internal.stats.matchStats.lock, { fixtureCode });
    return null;
  },
});

/** Locks the match if it is complete and its time has come by `now`, each dubious goal still waiting
 *  left as the rules picked it (`S24.22`); returns when it locks where that is still to come. One not
 *  complete, or locked already, is left as it is, so a lock asked for twice happens once. */
export async function lockIfDue(ctx: MutationCtx, fixtureCode: number, now: number): Promise<number | null> {
  const status = await statusOf(ctx, fixtureCode);
  if (status === null || !lockable(status)) return null;
  const { fullTimeAt, workedOut } = status;
  // One provisional only for worked-out stats is timed from full time (S07.16).
  const completeAt = status.completeAt ?? (workedOut ? fullTimeAt : undefined);
  if (completeAt === undefined) throw new Error(`match ${fixtureCode} is complete with no completeAt`);
  const lockAt = await lockAtOf(ctx, { fixtureCode, fullTimeAt, completeAt, workedOut });
  if (now < lockAt) return lockAt;
  await closeWaiting(ctx, fixtureCode);
  await ctx.db.patch("matchStatsStatus", status._id, { state: "locked", lockedAt: Date.now() });
  for (const row of await matchRecordsOf(ctx, fixtureCode, "its lock")) {
    await ctx.db.patch("playerMatchStats", row._id, { state: "locked" });
  }
  if (inPremierLeague(status)) await askToStoreFinal(ctx, fixtureCode, { onlyIfGameweekFinal: true });
  return null;
}

/** Whether the match can lock when its time comes: complete, or provisional only for men whose stats
 *  were worked out (`S07.16`). */
const lockable = ({ state, workedOut }: Doc<"matchStatsStatus">) => state === "complete" || (state === "provisional" && workedOut === true);

/** What a late-stats run records: its row, and the kickoff `due` gave it. */
export const lateRunFields = { ...matchStatsSyncFields, unseenFrom: v.optional(v.number()) };
const lateRun = v.object(lateRunFields);

/** The run's row, and every match it tried marked tried then, whether it read, waited or failed;
 *  and the kickoff `due` said the next run reads the fixtures from, when it read. `of` is the
 *  competition it read, for a failure's email. */
export async function recordLateRun(
  ctx: MutationCtx,
  { unseenFrom, ...row }: Infer<typeof lateRun>,
  of: Parameters<typeof afterRunLogged>[3] = null,
): Promise<void> {
  await ctx.db.insert("matchStatsSyncs", row);
  if (unseenFrom !== undefined) await storeUnseenFrom(ctx, row.competition ?? PREMIER_LEAGUE, unseenFrom);
  await afterRunLogged(ctx, "matchStats", row, of);
  if (!row.outcome.ok) return;
  for (const fixtureCode of [...row.outcome.matches.map((match) => match.fixtureCode), ...row.outcome.waiting]) {
    const tried = await triedOf(ctx, fixtureCode);
    if (tried === null) await ctx.db.insert("matchStatsTries", { fixtureCode, triedAt: row.ranAt });
    else await ctx.db.patch("matchStatsTries", tried._id, { triedAt: row.ranAt });
  }
}

/** What a cron run with nothing due writes in place of its run row (#2002): only the kickoff to
 *  read the competition's fixtures from, the Premier League's where none is named. */
export const recordUnseenFrom = internalMutation({
  args: { competition: matchStatsSyncFields.competition, kickoff: v.number() },
  returns: v.null(),
  handler: async (ctx, { competition, kickoff }) => {
    await storeUnseenFrom(ctx, competition ?? PREMIER_LEAGUE, kickoff);
    return null;
  },
});

/** Stores the kickoff to read `competition`'s fixtures from, never moving it back: each run's is safe, since a
 *  status row is deleted only for a replay still to come, so the later of two runs' is too. */
async function storeUnseenFrom(ctx: MutationCtx, competition: number, kickoff: number) {
  const held = await unseenFromOf(ctx, competition);
  if (held === null) await ctx.db.insert("matchStatsUnseenFrom", { competition, kickoff });
  else if (kickoff > held.kickoff) await ctx.db.patch("matchStatsUnseenFrom", held._id, { kickoff });
}

export const latest = latestRuns("matchStatsSyncs", matchStatsSyncFields);

export function unseenFromOf(ctx: QueryCtx, competition: number) {
  return ctx.db
    .query("matchStatsUnseenFrom")
    .withIndex("by_competition", (q) => q.eq("competition", competition))
    .unique();
}

export function triedOf(ctx: QueryCtx, fixtureCode: number) {
  return ctx.db
    .query("matchStatsTries")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

type HeldRows = ReadonlyMap<number, Doc<"playerMatchStats">>;
/** A match's records to write over its `held` ones, in the match's state. */
type RowWrite = { competition: number; records: readonly PlayerMatchRecord[]; held: HeldRows; state: State };

/** Each record as sent, in the match's state: a new man inserted, a changed one replaced whole, a
 *  `gone` one deleted, and, for a Premier League match, season totals and season points moved with
 *  it. `counted` is the rows the season rows already count: the held ones, but none at a live match's full time, as its live writes counted
 *  nothing (#2006), so each of its records, a held one the read leaves out too, is counted then.
 *  `loading` moves only the totals of a man the site doesn't hold, gone from the league before the
 *  load, say: its end adds up every man held, and he would be short of these matches if he came back.
 *  `changed` names every man inserted or updated. */
export async function writeRecords(
  ctx: MutationCtx,
  write: RowWrite & { counted?: HeldRows; gone?: readonly Doc<"playerMatchStats">[]; loading?: boolean },
): Promise<{ inserted: number; updated: number; changed: number[] }> {
  const { competition, records, held, counted = held, gone = [], loading = false } = write;
  const written = await writeRows(ctx, write);
  for (const row of gone) await ctx.db.delete("playerMatchStats", row._id);
  if (!inPremierLeague({ competition })) return written;
  const sent = new Set([...records, ...gone].map(({ playerCode }) => playerCode));
  const leftOut = [...held.values()].filter(({ playerCode }) => !sent.has(playerCode) && !counted.has(playerCode));
  const moved: RecordChange[] = [...records, ...leftOut].flatMap((record) => {
    const row = counted.get(record.playerCode);
    if (row !== undefined && sameRecord(row, record)) return [];
    return [{ playerCode: record.playerCode, fixtureCode: record.fixtureCode, before: row && countedStats(row), after: countedStats(record) }];
  });
  // One gone never played, so only what he did unused (a booking, say) comes off, and no points.
  for (const row of gone) if (counted.has(row.playerCode)) moved.push({ playerCode: row.playerCode, fixtureCode: row.fixtureCode, before: countedStats(row), after: {} });
  if (loading) {
    const unheld: RecordChange[] = [];
    for (const change of moved) if ((await playerByCode(ctx, change.playerCode)) === null) unheld.push(change);
    await moveSeasonTotals(ctx, unheld);
    return written;
  }
  // Before any totals move, as their rows would hide a deployment whose older records have none.
  // Its rebuild sets every total afresh and then re-prices every season, so nobody is re-priced here.
  const rebuilding = records.length > 0 && (await rebuildTotalsIfNoneKept(ctx, records[0].fixtureCode));
  await moveSeasonTotals(ctx, moved);
  if (!rebuilding) await repriceChanged(ctx, [...records, ...leftOut], counted);
  return written;
}

/** Each record as sent, in the match's state, and nothing else: a new man inserted, under the season
 *  the match's kickoff falls in, a changed one replaced whole. The live tick's write (#2006); `writeRecords` moves the season rows with it. */
export async function writeRows(
  ctx: MutationCtx,
  { competition, records, held, state }: RowWrite,
): Promise<{ inserted: number; updated: number; changed: number[] }> {
  let inserted = 0;
  const changed: number[] = [];
  const seasonOf = readOnce((fixtureCode: number) => seasonOfMatch(ctx, fixtureCode, competition));
  for (const record of records) {
    const row = held.get(record.playerCode);
    if (row === undefined) {
      await ctx.db.insert("playerMatchStats", {
        ...record,
        state,
        competition,
        season: await seasonOf(record.fixtureCode),
        clubCode: record.clubCode ?? (await clubThatDay(ctx, record.playerCode)),
      });
      inserted += 1;
      changed.push(record.playerCode);
      continue;
    }
    const differs = !sameRecord(row, record);
    if (differs) changed.push(record.playerCode);
    if (!differs && row.state === state) continue;
    // A starter sent with no place keeps the one held, as a man sent with no club does.
    const formationPlace = record.formationPlace ?? (record.started ? row.formationPlace : undefined);
    await ctx.db.replace("playerMatchStats", row._id, { ...record, state, competition, season: row.season, clubCode: record.clubCode ?? row.clubCode, formationPlace });
  }
  return { inserted, updated: changed.length - inserted, changed };
}

/** His club now, as his record is first written while the match is played or just after: the club
 *  he played it for (#502), where the feed sends none. None for a man the football sync doesn't hold. */
async function clubThatDay(ctx: QueryCtx, playerCode: number): Promise<number | undefined> {
  return (await playerByCode(ctx, playerCode))?.clubCode;
}

/** A row for each whole record that differs from the locked one, unless the last row for him
 *  already says the same. A record not whole after the lock is a feed's gap, not a correction. */
async function recordLateCorrections(
  ctx: MutationCtx,
  records: PlayerMatchRecord[],
  held: Map<number, Doc<"playerMatchStats">>,
  seenAt: number,
): Promise<number> {
  let recorded = 0;
  for (const record of records) {
    if (!hasArrived(record)) continue;
    const changes = statChanges(held.get(record.playerCode)?.stats ?? {}, record.stats);
    if (changes.length === 0) continue;
    const { fixtureCode, playerCode } = record;
    const last = await ctx.db
      .query("lateStatCorrections")
      .withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", fixtureCode).eq("playerCode", playerCode))
      .order("desc")
      .first();
    if (last !== null && sameChanges(last.changes, changes)) continue;
    await ctx.db.insert("lateStatCorrections", { fixtureCode, playerCode, seenAt, changes });
    recorded += 1;
  }
  return recorded;
}

/** The same stats changed to the same values. Field by field: a stored object's keys come back sorted. */
function sameChanges(held: StatChange[], sent: StatChange[]): boolean {
  return (
    held.length === sent.length &&
    held.every((change, index) => {
      const other = sent[index];
      return change.stat === other.stat && change.locked === other.locked && change.sent === other.sent;
    })
  );
}
