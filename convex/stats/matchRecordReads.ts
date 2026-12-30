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

/** The most goals of one match a table keeps a row for (moved goals, dubious goals): far past any
 *  match's. More throws, never a silent cut. */
export const MATCH_GOALS_MOST = 40;

/** The match's goals waiting for the admin, and those he has settled (stats/dubiousGoalRows.ts). */
export function dubiousGoalsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"dubiousGoals">[]> {
  return takeAllOrThrow(
    ctx.db.query("dubiousGoals").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode)),
    MATCH_GOALS_MOST,
    `Match ${fixtureCode} holds more than ${MATCH_GOALS_MOST} dubious goals, so its lock can't be told`,
  );
}

/** The most hand-set figures one match holds: a handful of stats for each of its eighty men, with
 *  room. More throws, never a silent cut. */
const HAND_SET_MOST = 400;

/** Every figure the admin set by hand in the match (stats/handSetStats.ts lays them over its reads). */
export function handSetOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchStatEdits">[]> {
  return takeAllOrThrow(
    ctx.db.query("matchStatEdits").withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode)),
    HAND_SET_MOST,
    `Match ${fixtureCode} holds more than ${HAND_SET_MOST} hand-set figures, so some would be written over`,
  );
}

/** The abandoned mark on the match, the admin's or the feed's, or null with none (#904; match/abandonedMatches.ts). */
export function abandonedOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"abandonedMatches"> | null> {
  return ctx.db
    .query("abandonedMatches")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** When the admin took the mark off the match, or null while he hasn't (match/abandonedMatches.ts). */
export function takenBackOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"abandonedMarksTakenBack"> | null> {
  return ctx.db
    .query("abandonedMarksTakenBack")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** Whether the match is marked abandoned: it counts as never played (spec/05 S05.6). */
export const isAbandoned = async (ctx: QueryCtx, fixtureCode: number) => (await abandonedOf(ctx, fixtureCode)) !== null;
/** Whether the match is marked abandoned by the feed, not the admin (match/abandonedMatches.ts). */
export async function feedMarked(ctx: QueryCtx, fixtureCode: number): Promise<boolean> {
  const mark = await abandonedOf(ctx, fixtureCode);
  return mark !== null && mark.by === undefined;
}

/** The match's row in the stats window, provisional to locked, or null with none held. */
export function statusOf(ctx: QueryCtx, fixtureCode: number) {
  return ctx.db
    .query("matchStatsStatus")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** The match's live tick's compact row (livePrints.ts), or null while it has none: before its first
 *  live write, and from full time on. */
export function livePrintsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"liveMatchPrints"> | null> {
  return ctx.db
    .query("liveMatchPrints")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** Whether the match's records are live ones no season row counts yet: full time counts them. */
export async function countedNowhere(ctx: QueryCtx, fixtureCode: number): Promise<boolean> {
  return (await livePrintsOf(ctx, fixtureCode)) !== null;
}

/** Whether the match's stats are locked: final, no read changes them. */
export const isLocked = async (ctx: QueryCtx, fixtureCode: number) => (await statusOf(ctx, fixtureCode))?.state === "locked";

/** The match's records, every one: more than MATCH_RECORDS_MOST throws, saying what of the match's
 *  (`why`) would be cut short. */
export function matchRecordsOf(ctx: QueryCtx, fixtureCode: number, why: string): Promise<Doc<"playerMatchStats">[]> {
  return takeAllOrThrow(
    ctx.db.query("playerMatchStats").withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", fixtureCode)),
    MATCH_RECORDS_MOST,
    `Match ${fixtureCode} holds more than ${MATCH_RECORDS_MOST} records, so ${why} would be cut short`,
  );
}

/** The match as its live reads last stored it, or null before any. */
export function readMatchOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"sportmonksMatches"> | null> {
  return ctx.db
    .query("sportmonksMatches")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** One man's record in the match, or null with none held. */
export function matchRecordOf(ctx: QueryCtx, fixtureCode: number, playerCode: number): Promise<Doc<"playerMatchStats"> | null> {
  return ctx.db
    .query("playerMatchStats")
    .withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", fixtureCode).eq("playerCode", playerCode))
    .unique();
}
