import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { readOnce } from "../shared/readOnce";
import type { PlayerMatchRecord } from "./matchRecords";

// The figures the admin sets by hand (`S07.13`, `S07.17`; admin/matchStatEdits.ts), laid over a
// match's records wherever they are written, so a read never writes over one. Plain helpers: no
// Convex function lives here.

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

/** Each record with the admin's figures laid over its stats (`S07.17`). `fromFeed` says the records
 *  are a read's or full time's work-out: each figure's `feed` is then kept as the newest the read
 *  gave, except a man's held as last read (`S07.13`), as that read gave nothing new of him. */
export async function withHandSet(ctx: MutationCtx, records: readonly PlayerMatchRecord[], fromFeed: boolean): Promise<PlayerMatchRecord[]> {
  const figuresOf = readOnce((fixtureCode: number) => handSetOf(ctx, fixtureCode));
  const laid: PlayerMatchRecord[] = [];
  for (const record of records) {
    const figures = (await figuresOf(record.fixtureCode)).filter(({ playerCode }) => playerCode === record.playerCode);
    if (figures.length === 0) {
      laid.push(record);
      continue;
    }
    for (const figure of figures) {
      const sent = record.stats[figure.stat];
      if (fromFeed && record.held !== true && sent !== figure.feed) await ctx.db.patch("matchStatEdits", figure._id, { feed: sent });
    }
    laid.push({ ...record, stats: { ...record.stats, ...Object.fromEntries(figures.map(({ stat, value }) => [stat, value])) } });
  }
  return laid;
}
