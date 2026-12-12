import {
  paginationOptsValidator,
  type FunctionReference,
  type PaginationOptions,
  type PaginationResult,
  type WithoutSystemFields,
} from "convex/server";
import { v, type Infer, type Value } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalAction, internalMutation, type ActionCtx, type MutationCtx } from "../_generated/server";
import { outcomeOf } from "../shared/errors";
import { CRON_TRIGGER, cronRunOff, withHeartbeat } from "../heartbeats/heartbeat";
import { fixtureByCode } from "../shared/fixtures";
import { findClubByCode, playerByCode } from "../shared/players";
import { readFpl } from "./fpl/fpl";
import { PREMIER_LEAGUE } from "./sportmonks/sportmonksRaw";
import { clubRow, fixtureRecord, footballSyncFields, syncTrigger, gameweekRecord, playerRecord, tableWrites } from "../schema";
import { BATCH_SIZE, inBatches, latestRuns } from "../shared/syncRuns";
import { afterRunLogged } from "../admin/feedStatuses";
import { writeScores } from "./matchScores";
import { seedColours } from "./clubKits";
import { heldGameweek, heldGameweeksSeason } from "../gameweeks/seasonGameweeks";
import { inKickoffOrder, placeInWindows } from "../gameweeks/roundStarts";
import {
  afterKickoffsChanged,
  afterMatchesDropped,
  afterMatchesSent,
  afterPlayersDropped,
  afterPlayersSent,
  beforeGameweeksDropped,
  beforeMatchesWritten,
} from "./afterFootballSync";

// Issue #21: the real Premier League's clubs, players, fixtures and gameweeks, copied in from the
// football layer, and each match's score (#49, matchScores.ts). crons.ts runs it on a schedule;
// from the CLI: `npx convex run football/footballSync:run '{"trigger":"manual"}'`, then `football/footballSync:latest`.
// A held row the feed stops sending is kept and marked `droppedAt`, never deleted, and only by a
// sync that read the whole list (#64). Rows are matched on their stable key, a player on his
// `code`, so one sent again is unmarked in his own row. What follows the rows written, in the
// deadlines, stats, scoring, waivers and Scouting, runs from afterFootballSync.ts.

// The schema's counts are optional only for runs before #64; every run since writes them all.
type TableWrites = Required<Infer<typeof tableWrites>>;
const upserted = v.object({ inserted: v.number(), updated: v.number(), unmarked: v.number() });
type Upserted = Infer<typeof upserted>;

const footballTable = v.union(v.literal("clubs"), v.literal("players"), v.literal("fixtures"), v.literal("gameweeks"));
type FootballTable = Infer<typeof footballTable>;
/** A record or a held row, by the key it is matched on: a gameweek's season is absent only on a
 *  row from before #66. */
type Keyed = { code: number } | { season?: number; number: number };
/** A gameweek's key's step a season: past any gameweek number. */
const SEASON_KEY_STEP = 100;
/** A table's share of a sync that read none of it. */
const NO_WRITES: TableWrites = { received: 0, inserted: 0, updated: 0, marked: 0, unmarked: 0 };
const markedPage = v.object({ marked: v.number(), cursor: v.string(), isDone: v.boolean() });
type MarkedPage = Infer<typeof markedPage>;

/** What the log says, before the error, when a sync fails. */
export const SYNC_FAILED_LOG = "football sync failed";

export const run = internalAction({
  args: { trigger: syncTrigger },
  returns: v.null(),
  handler: async (ctx, { trigger }) => {
    if (cronRunOff(trigger)) return null;
    return withHeartbeat(trigger === CRON_TRIGGER ? "footballSync" : null, async () => {
      const ranAt = Date.now();
      const outcome: Infer<typeof footballSyncFields.outcome> = await outcomeOf(SYNC_FAILED_LOG, async () => {
        // The seam: swap `readFpl` for another feed's reader that returns the same `Football`.
        // It throws on a failed fetch or a changed payload, so only a whole list reaches `syncTable`.
        const football = await readFpl(ctx);
        return {
          ok: true as const,
          // Clubs first, so a player or a fixture never names a club not yet held.
          clubs: await syncTable(ctx, "clubs", internal.football.footballSync.upsertClubs, football.clubs, ranAt),
          players: await syncTable(ctx, "players", internal.football.footballSync.upsertPlayers, football.players, ranAt),
          // Gameweeks before fixtures, so a gameweek FPL stops sending keeps the deadline its matches
          // give before any of them moves (#202, deadlineRecorder.ts's keepDroppedDeadlines).
          gameweeks: await syncTable(ctx, "gameweeks", internal.football.footballSync.upsertGameweeks, football.gameweeks, ranAt),
          // Between seasons FPL sends no fixtures: last season's are left as they are, none marked (#66).
          fixtures: football.betweenSeasons
            ? NO_WRITES
            : // Earliest first: each round's first kickoff is in the first batch naming it (#1416).
              await syncTable(ctx, "fixtures", internal.football.footballSync.upsertFixtures, inKickoffOrder(football.fixtures), ranAt),
          ...(football.betweenSeasons && { betweenSeasons: true as const }),
          scores: await writeScores(ctx, "fpl", ranAt, football.scores),
        };
      });
      await ctx.runMutation(internal.football.footballSync.record, { trigger, ranAt, outcome });
      // Its matches' kickoffs arm the live tick (#1999, stats/liveTicks.ts).
      if (trigger === CRON_TRIGGER) await ctx.runMutation(internal.stats.liveTicks.arrange, { feed: "liveStats", ranTick: false, busy: null });
      return null;
    });
  },
});

export const upsertClubs = internalMutation({
  args: { rows: v.array(clubRow) },
  returns: upserted,
  handler: async (ctx, { rows }): Promise<Upserted> => {
    const upserted = await upsertEach(ctx, "clubs", rows, (row) => findClubByCode(ctx, row.code));
    // A club with no colours held gets its first from the file (clubKits.ts, #838).
    await seedColours(ctx, rows.map(({ code }) => code));
    return upserted;
  },
});

export const upsertPlayers = internalMutation({
  args: { rows: v.array(playerRecord) },
  returns: upserted,
  handler: async (ctx, { rows }): Promise<Upserted> => {
    const newcomers: number[] = [];
    const written: number[] = [];
    const upserted = await upsertEach(ctx, "players", rows, async (row) => {
      const held = await playerByCode(ctx, row.code);
      if (held === null || held.droppedAt !== undefined) newcomers.push(row.code);
      if (held === null) written.push(row.code);
      return held;
    }, ({ code }) => written.push(code));
    // New, or sent again after a gap (#1489); only the rows written move Scouting's (#2010).
    await afterPlayersSent(ctx, newcomers, written);
    return upserted;
  },
});

export const upsertFixtures = internalMutation({
  args: { rows: v.array(fixtureRecord) },
  returns: upserted,
  handler: async (ctx, { rows: sent }): Promise<Upserted> => {
    // In the same transaction as the kickoffs it may move (#150).
    await beforeMatchesWritten(ctx);
    // Each match is held in the gameweek its kickoff falls in, never the feed's round (#1416).
    const rows = await placeInWindows(ctx, sent, Date.now());
    const moved: WithoutSystemFields<Doc<"fixtures">>[] = [];
    let kickoffsChanged = false;
    const touched: (number | null)[] = [];
    const held = async (row: WithoutSystemFields<Doc<"fixtures">>) => {
      const fixture = await fixtureByCode(ctx, row.code);
      kickoffsChanged ||= fixture === null || fixture.kickoff !== row.kickoff;
      // Where each match new, moved, re-timed or sent again was and now is.
      if (fixture?.kickoff !== row.kickoff || fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) touched.push(fixture?.gameweek ?? null, row.gameweek);
      return fixture;
    };
    const upserted = await upsertEach(ctx, "fixtures", rows, held, (fixture, row) => {
      if (fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) moved.push(row);
    });
    await afterMatchesSent(ctx, moved, touched);
    if (kickoffsChanged && moved.length === 0) await afterKickoffsChanged(ctx);
    return upserted;
  },
});

export const upsertGameweeks = internalMutation({
  args: { rows: v.array(gameweekRecord) },
  returns: upserted,
  handler: (ctx, { rows }): Promise<Upserted> =>
    // Each season's are their own rows, never last season's overwritten (#66).
    upsertEach(ctx, "gameweeks", rows, (row) => heldGameweek(ctx, row)),
});

/** One page of `table`'s held rows not yet marked: each not in `sentKeys` is marked `droppedAt`.
 *  A page at a time, because a table's every unmarked row is read. */
export const markDropped = internalMutation({
  args: {
    table: footballTable,
    sentKeys: v.array(v.number()),
    droppedAt: v.number(),
    paginationOpts: paginationOptsValidator,
  },
  returns: markedPage,
  handler: async (ctx, { table, sentKeys, droppedAt, paginationOpts }): Promise<MarkedPage> => {
    // Dropping a match can move its gameweek's first kickoff: as upsertFixtures (#150).
    if (table === "fixtures") await beforeMatchesWritten(ctx);
    const sent = new Set(sentKeys);
    const page = await unmarkedPage(ctx, table, paginationOpts);
    const dropped = page.page.filter((held) => !sent.has(keyOf(held)));
    // A gameweek of this season FPL stops sending keeps its last deadline (#202); last season's,
    // left out once FPL sends the new one's, are only marked (#66).
    if (table === "gameweeks") {
      const season = await heldGameweeksSeason(ctx);
      const thisSeason = (dropped as Doc<"gameweeks">[]).filter((held) => held.season === season);
      await beforeGameweeksDropped(ctx, thisSeason.map(({ number }) => number));
    }
    await Promise.all(dropped.map((held) => ctx.db.patch(table, held._id, { droppedAt })));
    // On the players table, its page holds players: each leaves Scouting's list with his row (#1559).
    if (table === "players") await afterPlayersDropped(ctx, (dropped as Doc<"players">[]).map(({ code }) => code));
    if (table === "fixtures") await afterMatchesDropped(ctx, dropped as Doc<"fixtures">[]); // Its page holds fixtures.
    return { marked: dropped.length, cursor: page.continueCursor, isDone: page.isDone };
  },
});

export const record = internalMutation({
  args: footballSyncFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("footballSyncs", row);
    await afterRunLogged(ctx, "football", row);
    return null;
  },
});

export const latest = latestRuns("footballSyncs", footballSyncFields);

/** One page of `table`'s rows not yet marked dropped, so a row marked by an earlier sync is never
 *  read again. Paging an index on `droppedAt` while marking is safe: a row this page marks leaves
 *  the range at or before the cursor, so no later page skips or repeats a row; and this run's
 *  upserts all finish before its first mark page (syncTable), so no kickoff moves a fixture past
 *  the cursor. */
function unmarkedPage(
  ctx: MutationCtx,
  table: FootballTable,
  paginationOpts: PaginationOptions,
): Promise<PaginationResult<Doc<FootballTable>>> {
  switch (table) {
    case "clubs":
      return ctx.db.query("clubs").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).paginate(paginationOpts);
    case "players":
      return ctx.db.query("players").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).paginate(paginationOpts);
    case "fixtures":
      return ctx.db
        .query("fixtures")
        .withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined))
        .paginate(paginationOpts);
    case "gameweeks":
      return ctx.db.query("gameweeks").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).paginate(paginationOpts);
  }
}

/** A row's stable key: a club's, player's or match's season-stable code, or a gameweek's season
 *  and number, 202605 for 2026/27's gameweek 5, so last season's is never taken for this one's
 *  (#66). A row from before #66, with no season, keys on its number alone. */
export function keyOf(row: Keyed): number {
  if ("code" in row) return row.code;
  return row.season === undefined ? row.number : row.season * SEASON_KEY_STEP + row.number;
}

/** Every row the feed sent, upserted in batches of `BATCH_SIZE`; then every held row it did not
 *  send is marked as dropped at `ranAt`. */
async function syncTable<Row extends Keyed>(
  ctx: ActionCtx,
  table: FootballTable,
  upsertBatch: FunctionReference<"mutation", "internal", { rows: Row[] }, Upserted>,
  rows: Row[],
  ranAt: number,
): Promise<TableWrites> {
  const writes: TableWrites = { received: rows.length, inserted: 0, updated: 0, marked: 0, unmarked: 0 };
  for (const sent of inBatches(rows)) {
    const batch: Upserted = await ctx.runMutation(upsertBatch, { rows: sent });
    writes.inserted += batch.inserted;
    writes.updated += batch.updated;
    writes.unmarked += batch.unmarked;
  }
  const sentKeys = rows.map(keyOf);
  let cursor: string | null = null;
  for (let isDone = false; !isDone; ) {
    const page: MarkedPage = await ctx.runMutation(
      internal.football.footballSync.markDropped,
      { table, sentKeys, droppedAt: ranAt, paginationOpts: { cursor, numItems: BATCH_SIZE } },
    );
    writes.marked += page.marked;
    ({ cursor, isDone } = page);
  }
  return writes;
}

/** Inserts each row new to its table and patches each that changed or was marked dropped, found
 *  by its stable key with `find`, handing each patched one to `patching` first; a row already
 *  held as sent is not written. */
async function upsertEach<Table extends FootballTable>(
  ctx: MutationCtx,
  table: Table,
  rows: WithoutSystemFields<Doc<Table>>[],
  find: (row: WithoutSystemFields<Doc<Table>>) => Promise<Doc<Table> | null>,
  patching?: (held: Doc<Table>, row: WithoutSystemFields<Doc<Table>>) => void,
): Promise<Upserted> {
  const upserted: Upserted = { inserted: 0, updated: 0, unmarked: 0 };
  await Promise.all(
    rows.map(async (sent) => {
      const row = { ...sent, competition: PREMIER_LEAGUE }; // every row is the Premier League's (S20.39)
      const held = await find(row);
      if (held === null) {
        await ctx.db.insert(table, row);
        upserted.inserted += 1;
        return;
      }
      const changed = !sameFields(row, held);
      const sentAgain = held.droppedAt !== undefined;
      if (changed) upserted.updated += 1;
      if (sentAgain) upserted.unmarked += 1;
      if (!changed && !sentAgain) return;
      patching?.(held, row);
      // A record holds every field but `droppedAt`, so the patch rewrites the rest of the row, and
      // `droppedAt: undefined` removes the mark (Convex drops a field patched to undefined).
      await ctx.db.patch(table, held._id, sentAgain ? { ...row, droppedAt: undefined } : row);
    }),
  );
  return upserted;
}

/** Every field the feed sent equals the held one. The records are flat, so `===` compares them;
 *  `droppedAt` is the platform's, never sent, so it is not compared. */
export function sameFields(row: Record<string, Value>, held: Record<string, Value>): boolean {
  return Object.keys(row).every((field) => row[field] === held[field]);
}
