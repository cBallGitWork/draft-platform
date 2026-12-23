// One record per player per match (#27, spec/07 "Match stats"): when a record is whole, when a match
// is complete and when it locks. Pure: no I/O and no clock, so the same reads always give the same
// answers. The records themselves are Sportmonks' (football/sportmonks/sportmonksPlayerStats.ts).

import type { Infer } from "convex/values";
import type { lateStatChange, playerMatchRecord } from "../schema";

export type PlayerMatchRecord = Infer<typeof playerMatchRecord>;
export type StatChange = Infer<typeof lateStatChange>;
type Stats = Record<string, number>;

/** The most match records one player's read takes: 38 a season, kept season on season, so ten
 *  seasons with room. More throws, never a silent cut. */
export const PLAYER_RECORDS_MOST = 500;

/** Players worked out in one transaction of a page-at-a-time run (season totals, season points,
 *  stars): each reads his own records, up to a season's 38 and more across seasons, so 25 stays
 *  well inside a mutation's reads. */
export const PLAYERS_PAGE = 25;

/** The most players one season's read takes (season totals, season points, stars): FPL lists about
 *  800 a season, with room. More throws, never a silent cut. */
export const SEASON_PLAYERS_MOST = 1500;

/** A record's minutes, and his start, under the names they are kept by. */
export const MINUTES_STAT = "minutes";
export const STARTS_STAT = "game_started";

// The names a record keeps the plainest stats under, each typed once here (statKeys.ts
// re-exports them for the scoring).
export const GOALS = "goals_scored";
export const ASSISTS = "assists";
export const YELLOW_CARDS = "yellow_cards";
export const RED_CARDS = "red_cards";
export const SAVES = "saves";
export const CLEAN_SHEETS = "clean_sheets";
export const GOALS_CONCEDED = "goals_conceded";
export const PENALTIES_SAVED = "penalties_saved";
export const OWN_GOALS = "own_goals";
export const PENALTIES_MISSED = "penalties_missed";

/** The stats a goal, an assist, a card or an own goal moves, under the names they are kept by:
 *  what the matchup's commentary prices them by (#44, #835). */
export const EVENT_STATS = { goals: GOALS, assists: ASSISTS, yellowCards: YELLOW_CARDS, redCards: RED_CARDS, ownGoals: OWN_GOALS } as const;

/** His whole record has arrived: his stats sent, or enough to know he never came on. */
export function isWhole(record: Pick<PlayerMatchRecord, "played" | "arrived">): boolean {
  return record.played === false || (record.arrived.fpl && record.arrived.pl);
}

/** No feed has sent his stats. */
const nothingSent = ({ arrived }: Pick<PlayerMatchRecord, "arrived">) => !arrived.fpl && !arrived.pl;

/** The stats a man has for being on the pitch at all, whatever he did there: worked out from the
 *  lineups, the substitutions and the result (sportmonksPlayerStats.ts), never from his own stats. */
export const FOR_BEING_ON = {
  appearances: "appearances",
  started: STARTS_STAT,
  subOn: "total_sub_on",
  subOff: "total_sub_off",
  wins: "wins",
  draws: "draws",
  losses: "losses",
} as const;
const FOR_BEING_ON_STATS: ReadonlySet<string> = new Set(Object.values(FOR_BEING_ON));

/** Whether a record shows minutes, or any stat a man has to do something for. */
const didSomething = ({ stats }: Pick<PlayerMatchRecord, "stats">) => Object.entries(stats).some(([stat, value]) => value !== 0 && !FOR_BEING_ON_STATS.has(stat));

/** A read cut off for him: a feed's part of his record that an earlier read brought, this one
 *  lacks. His points stay as last read until a read brings it again (spec/10 `S10.12`). A read with
 *  nothing of his that says he never came on is cut off only where the held record shows he did
 *  something: a man first sent as on by mistake is taken at the newer read's word. */
function isCutOff(held: Pick<PlayerMatchRecord, "arrived" | "stats">, sent: Pick<PlayerMatchRecord, "played" | "arrived">): boolean {
  if (sent.played === false && nothingSent(sent)) return didSomething(held);
  return (held.arrived.fpl && !sent.arrived.fpl) || (held.arrived.pl && !sent.arrived.pl);
}

/** His record as held, in a read's shape: a stored row's own fields left out. */
function asRecord({ playerCode, fixtureCode, started, played, arrived, stats, clubCode, held }: PlayerMatchRecord): PlayerMatchRecord {
  return { playerCode, fixtureCode, started, played, arrived, stats, clubCode, held };
}

/** His last read, marked held (`S07.13`), for a full-time read that no longer names him. */
export const asHeld = (row: PlayerMatchRecord): PlayerMatchRecord => ({ ...asRecord(row), held: true });

/** Whether only one of the two arrival marks is on, as only a record the two old feeds wrote can be: a
 *  gap filled after the lock (#805), so it holds no match back. Goes when the marks become one (#3445). */
export const isHalfSent = ({ arrived }: Pick<PlayerMatchRecord, "arrived">) => arrived.fpl !== arrived.pl;

/** What a read cut off for him leaves: his held record, and, where it sent none of his stats, what
 *  it did say of him (his start, his result, worked out from the match) over his last stats, marked
 *  held (`S07.13`). One that says he never came on is wrong of him, so none of it is taken. */
function lastReadOf(row: PlayerMatchRecord, sent: PlayerMatchRecord): PlayerMatchRecord {
  if (!nothingSent(sent)) return asRecord(row);
  if (sent.played === false) return asHeld(row);
  return { ...asHeld(row), started: sent.started, played: sent.played ?? row.played, clubCode: sent.clubCode ?? row.clubCode, stats: { ...row.stats, ...sent.stats } };
}

/** A read's records with each man it is cut off for (`isCutOff`) keeping his last read
 *  (`lastReadOf`), and whether any was (`S10.12`). */
export function withCutOffHeld(
  records: readonly PlayerMatchRecord[],
  held: ReadonlyMap<number, PlayerMatchRecord>,
): { records: PlayerMatchRecord[]; cutOff: boolean } {
  let cutOff = false;
  const kept = records.map((record) => {
    const row = held.get(record.playerCode);
    if (row === undefined || !isCutOff(row, record)) return record;
    cutOff = true;
    return lastReadOf(row, record);
  });
  return { records: kept, cutOff };
}

/** His stats once his whole record has arrived (isWhole), or null until then: what scoring prices. */
export function statsIfWhole(record: Pick<PlayerMatchRecord, "played" | "arrived" | "stats">): Stats | null {
  return isWhole(record) ? record.stats : null;
}

/** A stat's value, or null (shown "—", spec/14) while his whole record has not arrived. Once it
 *  has, a stat it leaves out is 0, and so is one a correction took away. */
export function statValue(record: Pick<PlayerMatchRecord, "played" | "arrived" | "stats">, stat: string): number | null {
  return isWhole(record) ? (record.stats[stat] ?? 0) : null;
}

/** Every man who played has his whole record: a match read at full time stops being provisional. */
export function isMatchComplete(records: readonly PlayerMatchRecord[]): boolean {
  return records.length > 0 && records.every(isWhole);
}

/** When a complete match locks: the window after full time, or, for a match whose last record
 *  arrived after that, the window after it arrived (spec/07). */
export function lockTime(fullTimeAt: number, completeAt: number, windowMs: number): number {
  return completeAt <= fullTimeAt + windowMs ? fullTimeAt + windowMs : completeAt + windowMs;
}

/** Each stat whose sent value differs from the locked one, by name; a stat left out counts as 0. */
export function statChanges(locked: Stats, sent: Stats): StatChange[] {
  return [...new Set([...Object.keys(locked), ...Object.keys(sent)])]
    .sort()
    .map((stat) => ({ stat, locked: locked[stat] ?? 0, sent: sent[stat] ?? 0 }))
    .filter((change) => change.locked !== change.sent);
}
