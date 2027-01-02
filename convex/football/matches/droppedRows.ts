import { paginationOptsValidator, type FunctionReference } from "convex/server";
import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type ActionCtx } from "../../_generated/server";
import type { fixtureRecord, tableWrites } from "../../schema";
import { PREMIER_LEAGUE } from "../../shared/competitions";
import { footballTable, keyOf, unmarkedPage, waitsForSecondRead, type FootballTable, type Keyed, type Upserted } from "./heldRows";
import { heldFixturesSeason, seasonOfMatches } from "./fixtures";
import { inOneOf, testGameweeksHeld } from "../../shared/testGameweeks";
import { BATCH_SIZE, inBatches } from "../../shared/syncRuns";
import { heldGameweeksSeason } from "../../gameweeks/seasonGameweeks";
import { seasonStartYear } from "../../shared/time";
import { inKickoffOrder } from "../../gameweeks/roundStarts";
import { afterMatchesDropped, afterPlayersDropped, afterSeasonMoved, beforeGameweeksDropped, beforeMatchesWritten } from "./afterFootballSync";

// A sync of one table of a competition: what the feed sent upserted in batches (footballRows.ts
// writes each), then every held row of it the feed did not send marked `droppedAt`, never deleted,
// and only by a sync that read the whole list (#64).

// The schema's counts are optional only for runs before #64; every run since writes them all.
export type TableWrites = Required<Infer<typeof tableWrites>>;
/** A table's share of a sync that read none of it. */
export const NO_WRITES: TableWrites = { received: 0, inserted: 0, updated: 0, marked: 0, unmarked: 0 };
const markedPage = v.object({ marked: v.number(), cursor: v.string(), isDone: v.boolean() });
type MarkedPage = Infer<typeof markedPage>;

/** The competition a sync's rows are for, by Sportmonks' league id. */
const competition = v.number();

/** One page of the competition's held rows in `table` not yet marked: each not in `sentKeys` is
 *  marked `droppedAt`. A page at a time, because a table's every unmarked row is read. Where
 *  `secondReadDecides` (the sync's), a man or a match with a kickoff waits a read (#4730), a match
 *  only if it is of `sentSeason`, the season of the matches sent (#4757). */
export const markDropped = internalMutation({
  args: {
    table: footballTable,
    competition,
    sentKeys: v.array(v.number()),
    droppedAt: v.number(),
    secondReadDecides: v.optional(v.boolean()),
    sentSeason: v.optional(v.number()),
    paginationOpts: paginationOptsValidator,
  },
  returns: markedPage,
  handler: async (ctx, { table, competition, sentKeys, droppedAt, secondReadDecides = false, sentSeason, paginationOpts }): Promise<MarkedPage> => {
    const isSite = competition === PREMIER_LEAGUE;
    // Dropping a match can move its gameweek's first kickoff: as upsertFixtures (#150).
    const season = isSite && table === "fixtures" ? await heldFixturesSeason(ctx) : null;
    if (isSite && table === "fixtures") await beforeMatchesWritten(ctx);
    const sent = new Set(sentKeys);
    const page = await unmarkedPage(ctx, table, competition, paginationOpts);
    // A man this season's line-ups named, whom no squad sends, stays until it ends (S20.52).
    const inLineups = (held: Doc<FootballTable>) => "lineupSeason" in held && held.lineupSeason === seasonStartYear(droppedAt);
    const notSent = page.page.filter((held) => !sent.has(keyOf(held)) && !inLineups(held));
    const missedOnce = secondReadDecides ? notSent.filter((held) => waitsForSecondRead(table, held, sentSeason)) : [];
    await Promise.all(missedOnce.map((held) => ctx.db.patch(table, held._id, { unsentAt: droppedAt })));
    const unsent = notSent.filter((held) => !missedOnce.includes(held));
    const testPlayed = isSite && table === "fixtures" ? await testGameweeksHeld(ctx) : null;
    // On the fixtures table, its page holds fixtures: one in a gameweek test mode has finished stays (S20.47).
    const dropped = testPlayed === null ? unsent : unsent.filter((held) => !inOneOf(testPlayed, held as Doc<"fixtures">));
    // A gameweek of this season the feed stops sending keeps its last deadline (#202); last
    // season's, left out once the feed sends the new one's, are only marked (#66).
    if (isSite && table === "rounds") {
      const heldSeason = await heldGameweeksSeason(ctx);
      const thisSeason = (dropped as Doc<"rounds">[]).filter((held) => held.season === heldSeason);
      await beforeGameweeksDropped(ctx, thisSeason.map(({ number }) => number));
    }
    await Promise.all(dropped.map((held) => ctx.db.patch(table, held._id, { droppedAt })));
    // On the players table, its page holds players: each leaves Scouting's list with his row (#1559).
    if (isSite && table === "players") await afterPlayersDropped(ctx, (dropped as Doc<"players">[]).map(({ playerId }) => playerId));
    if (isSite && table === "fixtures") {
      await afterMatchesDropped(ctx, dropped as Doc<"fixtures">[]); // Its page holds fixtures.
      await afterSeasonMoved(ctx, season);
    }
    return { marked: dropped.length, cursor: page.continueCursor, isDone: page.isDone };
  },
});

/** Every match of the competition the feed sent, written as `syncTable` writes: earliest first, so
 *  each round's first kickoff is in the first batch naming it (#1416). */
export const syncFixtures = (ctx: ActionCtx, rows: Infer<typeof fixtureRecord>[], run: SyncOf) =>
  syncTable(ctx, "fixtures", internal.football.matches.footballRows.upsertFixtures, inKickoffOrder(rows), { ...run, sentSeason: seasonOfMatches(rows) ?? undefined });

/** The competition a sync's rows are for, when it ran, and for matches, the season they are for. */
interface SyncOf {
  competition: number;
  ranAt: number;
  sentSeason?: number;
}

/** Every row the feed sent for the competition, upserted in batches of `BATCH_SIZE`; then every
 *  held row of it the feed did not send is marked as dropped at `ranAt` (`markDropped`, #4730). */
export async function syncTable<Row extends Keyed>(
  ctx: ActionCtx,
  table: FootballTable,
  upsertBatch: FunctionReference<"mutation", "internal", { competition: number; rows: Row[] }, Upserted>,
  rows: Row[],
  { competition, ranAt, sentSeason }: SyncOf,
): Promise<TableWrites> {
  const writes: TableWrites = { ...NO_WRITES, received: rows.length };
  for (const sent of inBatches(rows)) {
    const batch: Upserted = await ctx.runMutation(upsertBatch, { competition, rows: sent });
    writes.inserted += batch.inserted;
    writes.updated += batch.updated;
    writes.unmarked += batch.unmarked;
  }
  const sentKeys = rows.map(keyOf);
  let cursor: string | null = null;
  for (let isDone = false; !isDone; ) {
    const page: MarkedPage = await ctx.runMutation(
      internal.football.matches.droppedRows.markDropped,
      { table, competition, sentKeys, droppedAt: ranAt, secondReadDecides: true, sentSeason, paginationOpts: { cursor, numItems: BATCH_SIZE } },
    );
    writes.marked += page.marked;
    ({ cursor, isDone } = page);
  }
  return writes;
}
