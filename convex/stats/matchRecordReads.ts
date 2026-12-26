import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";

// A match's records as held, read whole, the state they are in, and the abandoned mark that empties
// them (#904): the one read the stat writes (matchStats.ts, liveStats.ts), the scorer
// (heldMatches.ts) and the screens share (#1725). Plain helpers: no Convex function lives here, and
// nothing it imports reads back, so every one of those can import it without a loop.

/** The most records one match holds: one for each man two team sheets name, about forty. More
 *  throws, never a silent cut. */
export const MATCH_RECORDS_MOST = 80;

/** The abandoned mark on the match, the admin's or the feed's, or null with none (#904; match/abandonedMatches.ts). */
export function abandonedOf(ctx: QueryCtx, fixtureId: number): Promise<Doc<"abandonedMatches"> | null> {
  return ctx.db
    .query("abandonedMatches")
    .withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId))
    .unique();
}

/** Whether the match is marked abandoned: it counts as never played (spec/05 S05.6). */
export const isAbandoned = async (ctx: QueryCtx, fixtureId: number) => (await abandonedOf(ctx, fixtureId)) !== null;

/** The match's row in the stats window, provisional to locked, or null with none held. */
export function statusOf(ctx: QueryCtx, fixtureId: number) {
  return ctx.db
    .query("matchStatsStatus")
    .withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId))
    .unique();
}

/** The match's records, every one: more than MATCH_RECORDS_MOST throws, saying what of the match's
 *  (`why`) would be cut short. */
export function matchRecordsOf(ctx: QueryCtx, fixtureId: number, why: string): Promise<Doc<"playerMatchStats">[]> {
  return takeAllOrThrow(
    ctx.db.query("playerMatchStats").withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", fixtureId)),
    MATCH_RECORDS_MOST,
    `Match ${fixtureId} holds more than ${MATCH_RECORDS_MOST} records, so ${why} would be cut short`,
  );
}

/** The match as its live reads last stored it, or null before any. */
export function readMatchOf(ctx: QueryCtx, fixtureId: number): Promise<Doc<"sportmonksMatches"> | null> {
  return ctx.db
    .query("sportmonksMatches")
    .withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId))
    .unique();
}

/** One man's record in the match, or null with none held. */
export function matchRecordOf(ctx: QueryCtx, fixtureId: number, playerId: number): Promise<Doc<"playerMatchStats"> | null> {
  return ctx.db
    .query("playerMatchStats")
    .withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", fixtureId).eq("playerId", playerId))
    .unique();
}
