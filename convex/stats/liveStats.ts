import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { inPremierLeague } from "../shared/competitions";
import { matchWrites } from "./matchStats";
import { writeRows } from "./matchRecordWrites";
import { withHandSet } from "./handSetStats";
import { livePrintsOf, matchRecordOf, matchRecordsOf, statusOf } from "./matchRecordReads";
import { delayPoints, recordPrint, undelayPoints } from "./livePrints";
import { withCutOffHeld, type PlayerMatchRecord } from "./matchRecords";
import { countedStats, moveSeasonTotals } from "./seasonStats";
import { playerMatchRecord, sideMatchOutcome } from "../schema";
import { inTestGameweek } from "../shared/testGameweeks";
import { storeThresholdSteps } from "../matchup/thresholdSteps";

// Issue #28: the stored side of the live tick (football/feed/sportmonksLive.ts), which hands
// each match before full time to `upsertLive`; from full time on it goes to
// `matchStats.upsertMatch`, as late stats' reads do.

/** One match's records as read at `readAt` before full time, every one provisional. A match already
 *  read at full time (a status row) is `upsertMatch`'s alone, so a tick racing late stats writes
 *  nothing; so does a read older than the last one written (spec/10 `S10.12`). `changed` names the
 *  men whose records moved. Nothing is recomputed here: the table works its points out on read
 *  (gameweekScorer/gameweekScores.ts), so the records written move it. The totals each passing a
 *  point where a rule's points change are stored as steps with the clock's `minute` (#44). Each
 *  record is checked against the match's compact row, and only a man who moved is read and
 *  written; season totals, season points and Scouting wait for full time (#2006, livePrints.ts).
 *  A read cut off for a man (`withCutOffHeld`), or leaving out one who had played, keeps what was
 *  held and marks the match's live points delayed; the next full read writes and clears it
 *  (`S10.12`). One left out who hasn't played was dropped from the bench: his record goes. A match
 *  of another competition than the Premier League has no steps looked for, as no league prices it.
 *  In a gameweek test mode has finished only its own writes, `inTestMode`, count (spec/20 S20.47). */
export const upsertLive = internalMutation({
  args: {
    fixtureId: v.number(),
    competition: v.number(),
    readAt: v.number(),
    minute: v.union(v.number(), v.null()),
    records: v.array(playerMatchRecord),
    inTestMode: v.optional(v.boolean()),
  },
  returns: v.object({
    ...matchWrites.fields,
    /** How storing the steps went, for the threshold lines feed's row (#522); null when none were
     *  looked for, the match being past full time or another competition's, or the read older than the
     *  last. */
    thresholdSteps: v.union(sideMatchOutcome, v.null()),
  }),
  handler: async (ctx, { fixtureId, competition, readAt, minute, records, inTestMode = false }) => {
    const status = await statusOf(ctx, fixtureId);
    if (status !== null) return { state: status.state, ...UNWRITTEN };
    if (!inTestMode && (await inTestGameweek(ctx, fixtureId))) return { state: "provisional" as const, ...UNWRITTEN };
    const prints = (await livePrintsOf(ctx, fixtureId)) ?? (await startPrints(ctx, fixtureId, competition));
    const state = "provisional" as const;
    if (prints.readAt !== undefined && readAt < prints.readAt) return { state, ...UNWRITTEN };
    const printed = new Map(prints.prints.map(({ playerId, print }) => [playerId, print]));
    const sentIds = new Set(records.map(({ playerId }) => playerId));
    const isMoved = (record: PlayerMatchRecord) => printed.get(record.playerId) !== recordPrint(record);
    const changed = records.filter(isMoved);
    const held = new Map<number, Doc<"playerMatchStats">>();
    for (const record of changed) {
      const row = await matchRecordOf(ctx, fixtureId, record.playerId);
      if (row !== null) held.set(row.playerId, row);
    }
    const read = withCutOffHeld(changed, held);
    // A man held as he was last tick has moved nothing, though his read never matches his print.
    const moved = read.records.filter(isMoved);
    // Its steps from his records as written: the admin's figures laid over the read, as over the held (S07.17, #4309).
    const laid = await withHandSet(ctx, moved, true);
    const thresholdSteps = inPremierLeague({ competition }) ? await storeThresholdSteps(ctx, fixtureId, minute, laid, held) : null;
    const written = await writeRows(ctx, { competition, records: laid, laid: true, held, state });
    for (const record of moved) printed.set(record.playerId, recordPrint(record));
    let missing = false;
    for (const playerId of [...printed.keys()].filter((code) => !sentIds.has(code))) {
      const row = await matchRecordOf(ctx, fixtureId, playerId);
      if (row?.played === true) missing = true;
      else {
        if (row !== null) await ctx.db.delete("playerMatchStats", row._id);
        printed.delete(playerId);
      }
    }
    const kept = moved.length > 0 || printed.size < prints.prints.length ? { prints: [...printed].map(([playerId, print]) => ({ playerId, print })) } : {};
    await ctx.db.patch("liveMatchPrints", prints._id, { ...kept, readAt });
    if (read.cutOff || missing) await delayPoints(ctx, fixtureId, readAt);
    else await undelayPoints(ctx, fixtureId);
    return { state, ...written, lateCorrections: 0, thresholdSteps };
  },
});

/** What a write that writes nothing returns, beside its state. */
const UNWRITTEN = { inserted: 0, updated: 0, changed: [], lateCorrections: 0, thresholdSteps: null };

/** Each live match's points marked delayed from `readAt`, as when a tick couldn't read it: they stay
 *  as last read, and the scoreboards say "Live points delayed" until a full read (spec/10 `S10.12`).
 *  A match with no live write yet has no points to hold. */
export const delayLivePoints = internalMutation({
  args: { fixtureIds: v.array(v.number()), readAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureIds, readAt }) => {
    for (const fixtureId of fixtureIds) if ((await livePrintsOf(ctx, fixtureId)) !== null) await delayPoints(ctx, fixtureId, readAt);
    return null;
  },
});

/** The match's compact row, made at its first live write. Records already held with none were
 *  written live before #2006 and counted in the season totals as they went: taken back out, so
 *  full time counts them once, as it does every live match's. The row is made first, so a player
 *  whose totals are rebuilt in that leaves this match out. Only a Premier League match's records
 *  are ever in the totals. */
async function startPrints(ctx: MutationCtx, fixtureId: number, competition: number): Promise<Doc<"liveMatchPrints">> {
  const id = await ctx.db.insert("liveMatchPrints", { fixtureId, prints: [] });
  const earlier = await matchRecordsOf(ctx, fixtureId, "taking its live records out of the season totals");
  const uncounted = earlier.map(({ playerId, ...row }) => ({ playerId, fixtureId, before: countedStats(row), after: {} }));
  if (uncounted.length > 0 && inPremierLeague({ competition })) await moveSeasonTotals(ctx, uncounted);
  const made = await ctx.db.get("liveMatchPrints", id);
  if (made === null) throw new Error(`Match ${fixtureId}'s compact row was made but can't be read`);
  return made;
}
