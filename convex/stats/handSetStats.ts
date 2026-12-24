import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { readOnce } from "../shared/readOnce";
import { GOALS, type PlayerMatchRecord } from "./matchRecords";

// The figures the admin sets by hand and the goals he moves (`S07.13`, `S07.17`, `S07.18`;
// admin/matchStatEdits.ts), laid over a match's records wherever they are written, so a read never
// writes over one. Plain helpers: no Convex function lives here.

/** The most hand-set figures one match holds: a handful of stats for each of its eighty men, with
 *  room. More throws, never a silent cut. */
export const HAND_SET_MOST = 400;

/** Every figure the admin set by hand in the match. */
export function handSetOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchStatEdits">[]> {
  return takeAllOrThrow(
    ctx.db.query("matchStatEdits").withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode)),
    HAND_SET_MOST,
    `Match ${fixtureCode} holds more than ${HAND_SET_MOST} hand-set figures, so some would be written over`,
  );
}

/** The figure the admin set for his stat in the match, or null with none. */
export function handSetFigureOf(ctx: QueryCtx, fixtureCode: number, playerCode: number, stat: string): Promise<Doc<"matchStatEdits"> | null> {
  return ctx.db
    .query("matchStatEdits")
    .withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode).eq("playerCode", playerCode).eq("stat", stat))
    .unique();
}

/** The most goals of one match the admin can have moved: far past any match's. More throws, never a
 *  silent cut. */
const MOVED_GOALS_MOST = 40;

/** Every goal the admin gave to another man in the match (`S07.18`). */
export function movedGoalsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"movedGoals">[]> {
  return takeAllOrThrow(
    ctx.db.query("movedGoals").withIndex("by_fixtureCode_and_eventId", (q) => q.eq("fixtureCode", fixtureCode)),
    MOVED_GOALS_MOST,
    `Match ${fixtureCode} holds more than ${MOVED_GOALS_MOST} moved goals, so some would be lost`,
  );
}

/** How many goals the admin's moves give him, less than none where they take his away. */
const goalsMovedTo = (moves: readonly Doc<"movedGoals">[], playerCode: number): number =>
  moves.reduce((sum, { from, to }) => sum + (to === playerCode ? 1 : 0) - (from === playerCode ? 1 : 0), 0);

/** His stats with `moved` goals more, never fewer than none. */
export const withGoalsMoved = (stats: Record<string, number>, moved: number): Record<string, number> =>
  moved === 0 ? stats : { ...stats, [GOALS]: Math.max(0, (stats[GOALS] ?? 0) + moved) };

/** Each record with the goals the admin moved (`S07.18`), then his figures, laid over its stats
 *  (`S07.17`). `fromFeed` says the records are a read's or full time's work-out: only then are the
 *  moves laid, as an admin's change starts from records holding them, and each figure's `feed` kept
 *  as the newest the read gave, moves and all; never for a man held as last read (`S07.13`), whose
 *  stats this read gave nothing new of and already hold them. */
export async function withHandSet(ctx: MutationCtx, records: readonly PlayerMatchRecord[], fromFeed: boolean): Promise<PlayerMatchRecord[]> {
  const figuresOf = readOnce((fixtureCode: number) => handSetOf(ctx, fixtureCode));
  const movesOf = readOnce((fixtureCode: number) => movedGoalsOf(ctx, fixtureCode));
  const laid: PlayerMatchRecord[] = [];
  for (const sent of records) {
    const fresh = fromFeed && sent.held !== true;
    const record = fresh ? { ...sent, stats: withGoalsMoved(sent.stats, goalsMovedTo(await movesOf(sent.fixtureCode), sent.playerCode)) } : sent;
    const figures = (await figuresOf(record.fixtureCode)).filter(({ playerCode }) => playerCode === record.playerCode);
    if (figures.length === 0) {
      laid.push(record);
      continue;
    }
    for (const figure of figures) {
      const given = record.stats[figure.stat];
      if (fresh && given !== figure.feed) await ctx.db.patch("matchStatEdits", figure._id, { feed: given });
    }
    laid.push({ ...record, stats: { ...record.stats, ...Object.fromEntries(figures.map(({ stat, value }) => [stat, value])) } });
  }
  return laid;
}
