import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { matchStatsState } from "../schema";
import { inPremierLeague } from "../shared/competitions";
import { playerByCode } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { withHandSet } from "./handSetStats";
import { sameRecord } from "./livePrints";
import type { PlayerMatchRecord } from "./matchRecords";
import { rebuildTotalsIfNoneKept } from "./seasonRebuilds";
import { repriceChanged } from "./seasonPointsQueue";
import { countedStats, moveSeasonTotals, seasonOfMatch, type RecordChange } from "./seasonStats";

// A match's records written (#27): the feeds' reads (matchStats.ts, liveStats.ts), a dubious goal
// settled (dubiousGoals.ts) and the admin's hand-set figures (admin/matchStatEdits.ts) all write
// through here, so his figures are laid over every one (`S07.17`). Plain helpers: no Convex function
// lives here.

type HeldRows = ReadonlyMap<number, Doc<"playerMatchStats">>;
/** A match's records to write over its `held` ones, in the match's state, the admin's hand-set
 *  figures laid over them (`S07.17`). `byHand` says they are an admin's change, not a read's, so no
 *  figure takes them as the feed's; `laid` that `withHandSet` has laid them already, so a read's
 *  threshold steps are worked out from the records as written (#4309). */
type RowWrite = { competition: number; records: readonly PlayerMatchRecord[]; held: HeldRows; state: Infer<typeof matchStatsState>; byHand?: boolean; laid?: boolean };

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
  const { competition, held, counted = held, gone = [], loading = false } = write;
  const records = await laidOver(ctx, write);
  const written = await writeLaidRows(ctx, { ...write, records });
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
export async function writeRows(ctx: MutationCtx, write: RowWrite): Promise<{ inserted: number; updated: number; changed: number[] }> {
  return writeLaidRows(ctx, { ...write, records: await laidOver(ctx, write) });
}

/** The write's records with the admin's answers laid over them, unless they are already. */
const laidOver = (ctx: MutationCtx, { records, byHand, laid }: RowWrite) => (laid === true ? records : withHandSet(ctx, records, byHand !== true));

/** `writeRows` with the hand-set figures already laid over the records. */
async function writeLaidRows(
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
