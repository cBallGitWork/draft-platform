import { HELD_STATS } from "../football/sportmonks/sportmonksPlayerStats";
import { FIRST_INSTRUCTIONS, shapeAllows } from "../lineup/instructions";
import { STARTER_COUNT } from "../lineup/lineup";
import { AREA_OF_POSITION, WIDE_LANES, type Cell, type Lane, type SlotPosition } from "../lineup/pitch";
import { DEFAULT_ROLES } from "../lineup/roles";
import { FORMATION_PLACES, placePosition } from "../positions/positionTables";
import { instructionTotal, roleTotal } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import { MINUTES_STAT, type PlayerMatchRecord } from "../stats/matchRecords";
import { NO_POSITION_NAMED, ROLE_TARGET_MARGIN } from "./balanceLabLimits";
import type { LabInstruction, LabReport, LabRole } from "./labReportShape";

// The rule balance lab (spec/14, The rule balance lab; #843): a backtest of a patch draft on the
// past seasons' real starts, "just to make sure a change is good". Pure: it saves nothing, so
// locked gameweeks keep their scores. Craig's answers on #843 (6 and 7 Nov 2026) settle it:
// - each role's average a start over its slot's real starts, against the slot's target role bonus
//   (spec/05 Roles), flagged more than ROLE_TARGET_MARGIN off it;
// - a past start counts in the slot his place in that match's formation gives (FORMATION_PLACES, as
//   his positions are read, S14.8); one with no place, or in a formation the table lacks, is left
//   out, and counted as skipped;
// - a role scoring a stat Sportmonks never sent for the past seasons held is "not tested", naming
//   those stats, with no average and no flag (S14.13);
// - Sportmonks began some stats part-way through the five seasons (recoveries, S20.40), so a season
//   that has none of a stat is left out of that role's average only; within a season that has it, a
//   man sent without it made none, as everywhere (spec/07 Match stats);
// - no biggest movers and no what-ifs on this season's results ("Drop what ifs").
// Each team instruction's average is for a whole XI (S14.9; Craig's answers on #1541, 12 Nov 2026):
// a club's eleven starters in one past match, each scored on his full match even after he came off,
// no sub counted, the shape read from where the starters lined up, and only XIs in a shape that
// allows the instruction. A stat blank for one starter counts as 0 ("zero is a number", S14.21). One
// scoring a stat no past season has is "not tested", naming it (S14.13), and a season without one of
// its stats is left out, as for a role.

/** Each slot's target role bonus a start (spec/05 Roles: half its gap in base points to strikers,
 *  plus 0.5 for every slot; Craig, 4 Nov 2026). */
export const ROLE_TARGETS: Readonly<Record<SlotPosition, number>> = {
  ST: 0.5,
  W: 0.6,
  CAM: 0.6,
  WM: 0.8,
  GK: 0.9,
  WB: 1.0,
  CM: 1.0,
  FB: 1.1,
  CDM: 1.1,
  CB: 1.2,
};

/** Where a starter lined up, as his record keeps it (schema/matchStats.ts `playerMatchRecord`). */
type StartPlace = NonNullable<PlayerMatchRecord["formationPlace"]>;

/** The centre lanes this many men of one position share on one line of a formation. */
const CENTRE_LANES: Readonly<Record<number, readonly Lane[]>> = { 1: ["centre"], 2: ["leftCentre", "rightCentre"], 3: ["leftCentre", "centre", "rightCentre"] };
/** The positions a formation has one of on each flank. */
const WIDE_POSITIONS: ReadonlySet<SlotPosition> = new Set(["FB", "WB", "WM", "W"]);

/** Where a past start stood: the slot he counts in, and the pitch's cell, for the shape his club's XI
 *  made (S14.9). */
interface Stood {
  slot: SlotPosition;
  cell: Cell;
}

/** Where a start at `at` stood, or null with no place, or one FORMATION_PLACES doesn't draw. His
 *  slot is the position his place gives. His line at the back is the defence, so a back five counts
 *  five there, as the presets' does. Which flank is which is not known, and changes nothing. */
function stoodAt(at: StartPlace | undefined): Stood | null {
  if (at === undefined) return null;
  const position = placePosition(at.formation, at.line, at.place);
  if (position === null || position === "SS") return null;
  if (position === "GK") return { slot: position, cell: { area: "goalkeeper", lane: "centre" } };
  const line = FORMATION_PLACES[at.formation][at.line - 1];
  const alike = line.flatMap((each, place) => (each === position ? [place] : []));
  const lanes = WIDE_POSITIONS.has(position) ? WIDE_LANES : CENTRE_LANES[alike.length];
  return { slot: position, cell: { area: at.line === 1 ? "defence" : AREA_OF_POSITION[position], lane: lanes[alike.indexOf(at.place)] } };
}

/** The slot a start at `at` counts in, or null for one that gives none. */
export const slotOfStart = (at: StartPlace | undefined): SlotPosition | null => stoodAt(at)?.slot ?? null;

/** The cell a start at `at` stands for, or null for one that gives none. */
export const cellOfStart = (at: StartPlace | undefined): Cell | null => stoodAt(at)?.cell ?? null;

/** One real start in a past season: the year the season starts, who started, the match, its kickoff
 *  and the club he started for, all by Sportmonks' ids, where he lined up (absent where Sportmonks
 *  didn't say), and his stats. */
export interface PastStart {
  season: number;
  player: number;
  fixture: number;
  kickoff: number;
  club: number;
  at?: StartPlace;
  stats: Readonly<Record<string, number>>;
}

/** The catalogue stats `counted` stands for, an own stat taken as its parts, A to Z. */
function catalogueStats(set: ScoringSet, counted: readonly { stat: string }[]): string[] {
  const stats = new Set<string>();
  for (const { stat } of counted) {
    const own = set.ownStats?.find((each) => each.stat === stat);
    for (const part of own?.parts ?? [{ stat }]) stats.add(part.stat);
  }
  return [...stats].sort();
}

/** The catalogue stats a role's bonus and cost count, an own stat taken as its parts, A to Z. */
export function roleStats(set: ScoringSet, role: string): string[] {
  const scoring = set.roles?.find((each) => each.role === role);
  return scoring === undefined ? [] : catalogueStats(set, [...scoring.bonus.parts, ...scoring.cost.parts]);
}

/** The catalogue stats the lab reads of each start for `set`: every one a role or a team instruction
 *  it scores counts, and his minutes, which a line can ask for. */
export function statsRead(set: ScoringSet): string[] {
  const roles = (set.roles ?? []).flatMap(({ role }) => roleStats(set, role));
  const instructions = (set.instructions ?? []).flatMap(({ lines }) => catalogueStats(set, lines.flatMap(({ stats }) => stats)));
  return [...new Set([MINUTES_STAT, ...roles, ...instructions])].sort();
}

/** The stats each past season has: any one of its starts was sent it. */
export type SentIn = ReadonlyMap<number, ReadonlySet<string>>;
const NONE_SENT: SentIn = new Map();

export function sentIn(starts: readonly PastStart[]): SentIn {
  const sent = new Map<number, Set<string>>();
  for (const { season, stats } of starts) {
    const has = sent.get(season) ?? new Set<string>();
    for (const stat of Object.keys(stats)) has.add(stat);
    sent.set(season, has);
  }
  return sent;
}

/** Those of `stats` no past season has: each the site never gets, and, with a season held, each none
 *  was sent. */
const neverSent = (stats: readonly string[], sent: SentIn): string[] =>
  stats.filter((stat) => !HELD_STATS.has(stat) || (sent.size > 0 && ![...sent.values()].some((has) => has.has(stat))));

/** Whether `season` has every one of `stats`, so what it counts can be tested on it. */
const hasEvery = (sent: SentIn, season: number, stats: readonly string[]): boolean => stats.every((stat) => sent.get(season)?.has(stat) === true);

/** The past starters whose match gives no position (S14.23, S14.25; Craig, 13 Nov 2026, on #1541:
 *  "We should just be using the roles per match"): each is given none, so is in no slot and no XI,
 *  and is flagged. How many, and the first NO_POSITION_NAMED by season and kickoff. */
export function startersWithNoPosition(starts: readonly PastStart[]): { count: number; first: PastStart[] } {
  const flagged = starts.filter(({ at }) => slotOfStart(at) === null);
  const first = flagged.toSorted((a, b) => a.season - b.season || a.kickoff - b.kickoff).slice(0, NO_POSITION_NAMED);
  return { count: flagged.length, first };
}

/** In hundredths, so a flag is never one floating point's noise. */
const hundredths = (points: number): number => Math.round(points * 100);

/** The average of `total` over `count`, to the hundredth; null over none. */
export const averageOf = (total: number, count: number): number | null => (count === 0 ? null : hundredths(total / count) / 100);

/** Whether an average lands more than ROLE_TARGET_MARGIN off its target. */
export const isOffTarget = (average: number, target: number): boolean => Math.abs(hundredths(average) - hundredths(target)) > hundredths(ROLE_TARGET_MARGIN);

/** A club's real XI in one past match: the season, and each starter whose match gives him a
 *  position, where he stood with his stats for the whole match. */
interface Xi {
  season: number;
  starters: (Stood & Pick<PastStart, "stats">)[];
}

/** Each club's real XI in each past match. */
function clubXis(starts: readonly PastStart[]): Xi[] {
  const xis = new Map<string, Xi>();
  for (const { season, fixture, club, at, stats } of starts) {
    const stood = stoodAt(at);
    if (stood === null) continue;
    const key = `${fixture} ${club}`;
    const xi = xis.get(key);
    if (xi === undefined) xis.set(key, { season, starters: [{ ...stood, stats }] });
    else xi.starters.push({ ...stood, stats });
  }
  return [...xis.values()];
}

/** A whole XI's points from an instruction: each starter's, at his slot, on his full match. */
const xiPoints = ({ starters }: Xi, set: ScoringSet, key: string): number => starters.reduce((total, { slot, stats }) => total + instructionTotal(stats, set, key, slot), 0);

/** Each team instruction the set scores, in its order: its average for a whole XI over the clubs'
 *  real XIs in a shape that allows it, or, where it scores a stat no past season has, not tested,
 *  naming those stats A to Z. An instruction outside the first set (FIRST_INSTRUCTIONS) needs no
 *  shape. */
function labInstructions(set: ScoringSet, xis: readonly Xi[], sent: SentIn): LabInstruction[] {
  return (set.instructions ?? []).map(({ instruction, lines }) => {
    const stats = catalogueStats(set, lines.flatMap((line) => line.stats));
    const missing = neverSent(stats, sent);
    if (missing.length > 0) return { instruction, missing };
    const needs = FIRST_INSTRUCTIONS.find((each) => each.key === instruction)?.needs ?? "anyShape";
    const allowed = xis.filter(({ season, starters }) => hasEvery(sent, season, stats) && shapeAllows(needs, starters.map(({ cell }) => cell)));
    const total = allowed.reduce((sum, xi) => sum + xiPoints(xi, set, instruction), 0);
    return { instruction, xis: allowed.length, average: averageOf(total, allowed.length) };
  });
}

/** Whether the past player may take the role. The admin's lab counts every start for every role in
 *  its slot; the redrawn roles' backtest only the men who may take it (roleBacktest.ts, `S05.29`). */
export type TakesRole = (player: PastStart["player"], role: string) => boolean;

/** Those of a slot's starts the role is tested on: each whose man may take it, in a season that has
 *  every stat it scores. */
export const testedStarts = (starts: readonly PastStart[], stats: readonly string[], role: string, takes: TakesRole, sent: SentIn): PastStart[] =>
  starts.filter((start) => takes(start.player, role) && hasEvery(sent, start.season, stats));

/** Each past start with a slot, by its slot, and how many have none. */
export function startsBySlot(starts: readonly PastStart[]): { bySlot: Map<SlotPosition, PastStart[]>; skipped: number } {
  const bySlot = new Map<SlotPosition, PastStart[]>();
  let skipped = 0;
  for (const start of starts) {
    const slot = slotOfStart(start.at);
    if (slot === null) {
      skipped += 1;
      continue;
    }
    const held = bySlot.get(slot);
    if (held === undefined) bySlot.set(slot, [start]);
    else held.push(start);
  }
  return { bySlot, skipped };
}

/** The lab's report on `set` from the past seasons' real starts: each role the set scores, slot by
 *  slot in SLOT_POSITIONS' order (DEFAULT_ROLES'), tested or not, and each team instruction it
 *  scores. */
export function balanceLab(set: ScoringSet, starts: readonly PastStart[], takes: TakesRole = () => true): LabReport {
  const { bySlot, skipped } = startsBySlot(starts);
  const sent = sentIn(starts);
  const roles: LabRole[] = [];
  for (const [slot, offered] of Object.entries(DEFAULT_ROLES) as [SlotPosition, (typeof DEFAULT_ROLES)[SlotPosition]][]) {
    const target = ROLE_TARGETS[slot];
    for (const { key: role } of offered) {
      if (set.roles?.some((each) => each.role === role) !== true) continue;
      const stats = roleStats(set, role);
      const inSlot = bySlot.get(slot) ?? [];
      // With no start in the slot, that is why it isn't tested, whatever others were sent.
      const missing = neverSent(stats, inSlot.length === 0 ? NONE_SENT : sent);
      if (missing.length > 0) {
        roles.push({ role, slot, target, missing });
        continue;
      }
      const tested = testedStarts(inSlot, stats, role, takes, sent);
      const total = tested.reduce((sum, start) => sum + roleTotal(start.stats, set, role), 0);
      const average = averageOf(total, tested.length);
      const offTarget = average !== null && isOffTarget(average, target);
      roles.push({ role, slot, target, starts: tested.length, average, offTarget });
    }
  }
  const xis = clubXis(starts);
  return {
    seasons: [...new Set(starts.map((start) => start.season))].sort((a, b) => a - b),
    starts: starts.length - skipped,
    startsSkipped: skipped,
    roles,
    instructions: labInstructions(set, xis, sent),
    xis: xis.length,
    xisShort: xis.filter(({ starters }) => starters.length < STARTER_COUNT).length,
  };
}
