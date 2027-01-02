import {
  type GenericTableInfo,
  type FilterBuilder,
  type PaginationOptions,
  type PaginationResult,
  type WithoutSystemFields,
} from "convex/server";
import { v, type Infer, type Value } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { inPremierLeague, PREMIER_LEAGUE, premierLeagueOnly } from "../../shared/competitions";
import { seasonStartYear } from "../../shared/time";

// How footballRows.ts and droppedRows.ts find, write and page the held clubs, players, fixtures and rounds: each row
// matched on its stable key, upserted only where it changed, and the unmarked rows read a page at a time.

export const upserted = v.object({ inserted: v.number(), updated: v.number(), unmarked: v.number() });
export type Upserted = Infer<typeof upserted>;

export const footballTable = v.union(v.literal("clubs"), v.literal("players"), v.literal("fixtures"), v.literal("rounds"));
export type FootballTable = Infer<typeof footballTable>;
type KeyedTable = Exclude<FootballTable, "rounds">;
/** A record or a held row, by the key it is matched on within its competition. */
export type Keyed = { playerId: number } | { fixtureId: number } | { clubId: number } | { season: number; number: number };
/** A round's key's step a season: past any round number. */
const SEASON_KEY_STEP = 100;

/** A row's stable key within its competition: a club's, player's or match's season-stable code, or
 *  a round's season and number, 202605 for 2026/27's round 5, so last season's is never taken for
 *  this one's (#66). */
export function keyOf(row: Keyed): number {
  // A player's row names his club too, so his own id is looked for first.
  if ("playerId" in row) return row.playerId;
  if ("fixtureId" in row) return row.fixtureId;
  if ("clubId" in row) return row.clubId;
  return row.season * SEASON_KEY_STEP + row.number;
}

/** One page of the competition's rows in `table` not yet marked dropped, so a row marked by an
 *  earlier sync is never read again; a row naming none is the Premier League's, from before rows
 *  named one. Paging an index on `droppedAt` while marking is safe: a row this page marks leaves
 *  the range at or before the cursor, so no later page skips or repeats a row; and this run's
 *  upserts all finish before its first mark page (syncTable), so no kickoff moves a fixture past
 *  the cursor. Rounds, a few dozen a season, are paged on their key, which no mark moves. */
export function unmarkedPage(
  ctx: MutationCtx,
  table: FootballTable,
  competition: number,
  paginationOpts: PaginationOptions,
): Promise<PaginationResult<Doc<FootballTable>>> {
  const itsOwn = (q: FilterBuilder<GenericTableInfo>) => (competition === PREMIER_LEAGUE ? premierLeagueOnly(q) : q.eq(q.field("competition"), competition));
  switch (table) {
    case "clubs":
      return ctx.db.query("clubs").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).filter(itsOwn).paginate(paginationOpts);
    case "players":
      return ctx.db.query("players").withIndex("by_droppedAt", (q) => q.eq("droppedAt", undefined)).filter(itsOwn).paginate(paginationOpts);
    case "fixtures":
      return ctx.db
        .query("fixtures")
        .withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined))
        .filter(itsOwn)
        .paginate(paginationOpts);
    case "rounds":
      return ctx.db
        .query("rounds")
        .withIndex("by_competition_and_season_and_number", (q) => q.eq("competition", competition))
        .filter((q) => q.eq(q.field("droppedAt"), undefined))
        .paginate(paginationOpts);
  }
}

/** Whether a held row the read left out waits for the next read before it is marked (#4730): a
 *  man, or a match with a kickoff, that the read before this one sent. A match of a season before
 *  `sentSeason`, the one the read's matches are for, never waits: last season's whole list, left
 *  out once the new one's is sent, goes at once, or both are held as current (#4757). */
export function waitsForSecondRead(table: FootballTable, held: Doc<FootballTable>, sentSeason?: number): boolean {
  if (table === "players") return (held as Doc<"players">).unsentAt === undefined;
  if (table !== "fixtures") return false;
  const { unsentAt, kickoff } = held as Doc<"fixtures">;
  return unsentAt === undefined && kickoff !== null && (sentSeason === undefined || seasonStartYear(kickoff) >= sentSeason);
}

/** The club, player or match held under `id`, dropped or not and in any competition: Sportmonks'
 *  ids are one across its leagues. */
export async function heldById<Table extends KeyedTable>(ctx: MutationCtx, table: Table, id: number): Promise<Doc<Table> | null> {
  const held = async (): Promise<Doc<KeyedTable> | null> => {
    switch (table as KeyedTable) {
      case "clubs":
        return ctx.db.query("clubs").withIndex("by_clubId", (q) => q.eq("clubId", id)).unique();
      case "players":
        return ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", id)).unique();
      case "fixtures":
        return ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", id)).unique();
    }
  };
  return (await held()) as Doc<Table> | null;
}

/** Inserts each row new to its table and patches each that changed or was marked dropped, found
 *  by its stable key with `find`, handing each patched one to `patching` first; a row already held
 *  as sent is not written. A row held for another competition moves to this one, a man transferred
 *  say, unless it is the Premier League's and still sent there: a man on loan is in both clubs'
 *  squads, and the league he is drafted from keeps him. */
export async function upsertEach<Table extends FootballTable>(
  ctx: MutationCtx,
  table: Table,
  rows: WithoutSystemFields<Doc<Table>>[],
  competition: number,
  find: (row: WithoutSystemFields<Doc<Table>>) => Promise<Doc<Table> | null>,
  patching?: (held: Doc<Table>, row: WithoutSystemFields<Doc<Table>>) => void,
): Promise<Upserted> {
  const upserted: Upserted = { inserted: 0, updated: 0, unmarked: 0 };
  await Promise.all(
    rows.map(async (sent) => {
      const row = { ...sent, competition }; // every row names its competition (S20.39)
      const held = await find(row);
      if (held === null) {
        await ctx.db.insert(table, row);
        upserted.inserted += 1;
        return;
      }
      const sentAgain = held.droppedAt !== undefined;
      if (competition !== PREMIER_LEAGUE && inPremierLeague({ competition: held.competition }) && !sentAgain) return;
      const changed = !sameFields(row, held);
      // One short read's mark (#4730), taken off as the row is sent again.
      const missedOnce = (held as { unsentAt?: number }).unsentAt !== undefined;
      if (changed) upserted.updated += 1;
      if (sentAgain) upserted.unmarked += 1;
      if (!changed && !sentAgain && !missedOnce) return;
      patching?.(held, row);
      // A record holds every field but `droppedAt` and `unsentAt`, so the patch rewrites the rest of
      // the row, and each set to undefined removes its mark (Convex drops a field patched to undefined).
      const marksOff = { ...(sentAgain && { droppedAt: undefined }), ...(missedOnce && { unsentAt: undefined }) };
      await ctx.db.patch(table, held._id, { ...row, ...marksOff });
    }),
  );
  return upserted;
}

/** Every field the feed sent equals the held one. The records are flat, so `===` compares them;
 *  `droppedAt` and `unsentAt` are the platform's, never sent, so they are not compared. */
function sameFields(row: Record<string, Value | undefined>, held: Record<string, Value | undefined>): boolean {
  return Object.keys(row).every((field) => row[field] === held[field]);
}
