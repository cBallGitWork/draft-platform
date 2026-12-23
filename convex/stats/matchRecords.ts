// One record per player per match, both feeds merged (#27, spec/07 "Match stats"): which feed's
// count is kept where both send a stat, when a record is whole, when a match is complete and when
// it locks. Pure: no I/O and no clock, so the same reads always give the same records.

import type { Infer } from "convex/values";
import type { FplStatLine } from "../football/fpl/fplLive";
import type { MatchSlot, PlStatLine } from "../football/premierLeague/plMatch";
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

/** A stat both feeds send, under each one's name. */
type StatInBothFeeds = { fpl: string; pl: string; kept: "fpl" | "pl" };

/** What a match's minutes are read from in each feed. */
const MINUTES: StatInBothFeeds = { fpl: "minutes", pl: "mins_played", kept: "fpl" };

/** A record's minutes, under the name it is kept by. */
export const MINUTES_STAT = MINUTES.fpl;

/** What a match's start is read from in each feed. */
const STARTS: StatInBothFeeds = { fpl: "starts", pl: "game_started", kept: "pl" };

/** A record's start, under the name it is kept by. */
export const STARTS_STAT = STARTS.pl;

// The names a record keeps stats both feeds send under, each typed once here (statKeys.ts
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

/** Whose count is kept where both feeds send a stat (spec/07: FPL's for goals, assists, minutes,
 *  cards, saves, clean sheets, goals conceded and penalties; the Premier League's for the rest).
 *  Those marked are Opta's usual names, not yet seen in a recording: a wrong one only leaves both
 *  feeds' counts stored. */
const STATS_IN_BOTH_FEEDS: StatInBothFeeds[] = [
  { fpl: GOALS, pl: "goals", kept: "fpl" },
  { fpl: ASSISTS, pl: "goal_assist", kept: "fpl" },
  MINUTES,
  { fpl: YELLOW_CARDS, pl: "yellow_card", kept: "fpl" },
  { fpl: RED_CARDS, pl: "red_card", kept: "fpl" }, // Opta's name, not yet seen
  { fpl: SAVES, pl: "saves", kept: "fpl" },
  { fpl: CLEAN_SHEETS, pl: "clean_sheet", kept: "fpl" },
  { fpl: GOALS_CONCEDED, pl: "goals_conceded", kept: "fpl" },
  { fpl: PENALTIES_SAVED, pl: "penalty_save", kept: "fpl" }, // Opta's name, not yet seen
  { fpl: PENALTIES_MISSED, pl: "att_pen_miss", kept: "fpl" }, // Opta's name, not yet seen
  { fpl: OWN_GOALS, pl: OWN_GOALS, kept: "pl" },
  STARTS,
];

/** FPL's own points, never stored (spec/07, spec/14): its bonus and BPS, and the two built on them. */
const FPL_POINTS = new Set(["bonus", "bps", "total_points", "in_dreamteam"]);

const keptFrom = (feed: StatInBothFeeds["kept"]) => STATS_IN_BOTH_FEEDS.filter((stat) => stat.kept === feed);
const droppedFromFpl = new Set([...FPL_POINTS, ...keptFrom("pl").map((stat) => stat.fpl)]);
/** FPL's name for each stat kept from FPL, by the Premier League's name for it. */
const fplNameForPl = new Map(keptFrom("fpl").map((stat) => [stat.pl, stat.fpl]));

/** The name a record keeps one of FPL's stats under: the Premier League's where its count is the
 *  one kept (`starts` as `game_started`), FPL's own otherwise, and null for FPL's own points, which
 *  are never stored. */
export function storedStatName(fplStat: string): string | null {
  if (FPL_POINTS.has(fplStat)) return null;
  return keptFrom("pl").find((stat) => stat.fpl === fplStat)?.pl ?? fplStat;
}

/** Both feeds' stats in one map: each feed's name for what only it sends, and the kept feed's for
 *  what both send. A feed whose record has not arrived adds nothing. A stat kept from FPL that
 *  FPL's arrived line leaves out takes the Premier League's count, under FPL's name: in a double
 *  gameweek FPL's line is a match's scoring block only, which lists just what moved his FPL points
 *  (fplLive.ts), so a keeper's saves or a forward's clean sheet would otherwise be lost. */
export function mergeStats(fpl: Stats | undefined, pl: Stats | undefined): Stats {
  const merged: Stats = {};
  for (const [stat, value] of Object.entries(pl ?? {})) {
    const fplName = fplNameForPl.get(stat);
    if (fplName === undefined) merged[stat] = value;
    else if (fpl !== undefined && !(fplName in fpl)) merged[fplName] = value;
  }
  for (const [stat, value] of Object.entries(fpl ?? {})) if (!droppedFromFpl.has(stat)) merged[stat] = value;
  return merged;
}

/** A record for every man either team sheet names. A man is whole once both feeds have sent him,
 *  or once one says an unused substitute played no minutes. FPL lists whole squads, so its line for
 *  a man neither sheet names is dropped when he played no minutes; one who played is a sheet that
 *  cannot be trusted, and throws. An empty Premier League list is read as not counted yet: even an
 *  unused substitute's carries `formation_place` (an assumption until a live match is recorded). */
export function matchRecords(
  fixtureCode: number,
  slots: readonly MatchSlot[],
  fplLines: readonly FplStatLine[],
  plLines: readonly PlStatLine[],
): PlayerMatchRecord[] {
  const fplByPlayer = linesByPlayer(fixtureCode, fplLines);
  const plByPlayer = linesByPlayer(fixtureCode, plLines);
  const named = new Set(slots.map((slot) => slot.playerCode));
  for (const [playerCode, stats] of fplByPlayer) {
    if (!named.has(playerCode) && (stats[MINUTES.fpl] ?? 0) > 0) {
      throw new Error(`FPL has player ${playerCode} playing in match ${fixtureCode}, whom neither team sheet names`);
    }
  }
  return slots.map((slot) => {
    const fpl = fplByPlayer.get(slot.playerCode);
    const plSent = plByPlayer.get(slot.playerCode);
    const pl = plSent !== undefined && Object.keys(plSent).length > 0 ? plSent : undefined;
    const minutes = minutesFrom(fpl, pl);
    return {
      playerCode: slot.playerCode,
      fixtureCode,
      started: slot.started,
      played: slot.started || (minutes === null ? null : minutes > 0),
      arrived: { fpl: fpl !== undefined, pl: pl !== undefined },
      stats: mergeStats(fpl, pl),
    };
  });
}

/** His minutes by FPL's count once it has sent him, by Opta's before; null while neither has. */
function minutesFrom(fpl: Stats | undefined, pl: Stats | undefined): number | null {
  if (fpl !== undefined) return fpl[MINUTES.fpl] ?? 0;
  return pl === undefined ? null : (pl[MINUTES.pl] ?? 0);
}

/** Each player's stats in this match, from lines that may hold other matches too. */
function linesByPlayer(fixtureCode: number, lines: readonly (FplStatLine | PlStatLine)[]): Map<number, Stats> {
  return new Map(lines.filter((line) => line.fixtureCode === fixtureCode).map((line) => [line.playerCode, line.stats]));
}

/** His whole record has arrived: both feeds' parts, or enough to know he never came on. */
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

/** Whether only one of the two feeds has sent him: a gap the other can fill after the lock (#805),
 *  so it holds no match back. Goes with the two feeds (#3452). */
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
