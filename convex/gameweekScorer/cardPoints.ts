// What one of a player's matches is worth, priced with no lineup. The card shows his base points at
// each position he has (spec/12, The player card; Craig, 31 Oct 2026), and the match page the
// first of them for a man in no lineup (spec/10): basePoints. The Squad tab, through
// scoredMatches.ts, prices a match no lineup counted at his best position: the slot his positions
// let him stand in (pitch.ts's playsCell) that scores the most for the match. Pure, so the queries
// and their tests price alike. It sits beside the scorer, which prices from it, so scoring never
// imports a screen's folder (ARCHITECTURE.md, the server's layers; #1581); the card's own
// convex/playerCard/cardPoints.ts re-exports it.

import { LINE_CELL, ALL_CELLS, playsCell, positionOfSlot, SLOT_POSITIONS, type Cell, type SlotPosition } from "../lineup/pitch";
import { ourPositions, POSITIONS, positionRank, type LeaguePosition, type Position } from "../positions/positionTables";
import { scoreMatch, type MatchPoints } from "../scoring/scoring";
import { inTenths, type MatchStats } from "../scoring/values";
import { statColumnOf } from "../scoring/categories";
import { priceFor } from "../scoring/priced";
import { rankAmong } from "../shared/ranks";
import { MINUTES_STAT } from "../stats/matchRecords";
import type { ScoringRule, ScoringSet } from "../scoring/scoringSet";
import { CLASSIC_SCORING } from "../scoring/classicScoring";
import { LINE_NAMES, type Line } from "../shared/lineNames";

/** How the Squad tab's match was priced: from his slot in a lineup, at his best position, or there
 *  but not counted: a bench player who didn't come on, at his best position, or his other match in
 *  a double gameweek that counts only his best, at his slot (spec/12, Squad). */
type ScoredAs = "slot" | "bestPosition" | "notCounted";

export interface CardPoints extends MatchPoints {
  scoredAs: ScoredAs;
  /** The slot's position he was priced at; null while his best can't be known: his record hasn't
   *  arrived, or he has no position yet. */
  position: SlotPosition | null;
}

/** His line in a classic league, which prices him in place of his positions; null there while he
 *  has none, and undefined in any other league (spec/22 `S22.19`). */
export type CardLine = Line | null | undefined;

/** The set a card prices under: the site's `set`, or classic's own in a classic league (spec/22
 *  `S22.13`). */
export const cardSet = (set: ScoringSet, classic: boolean): ScoringSet => (classic ? CLASSIC_SCORING : set);

/** The cell a man is priced at with no lineup: his position's, or his line's in a classic league;
 *  null while neither is known. */
export const cardCellOf = (position: SlotPosition | null, line: CardLine): Cell | null => (line === undefined ? position && cellAt(position) : line && LINE_CELL[line]);

/** His points for one match under `set` at his best position, with no role; in a classic league,
 *  under classic's set by his line, his position there (spec/22 `S22.22`). `record` is null while
 *  his whole record hasn't arrived, and every figure is then null. */
export function cardPoints(record: MatchStats | null, set: ScoringSet, positions: readonly Position[], line?: CardLine): CardPoints {
  if (line !== undefined) return { scoredAs: "bestPosition", ...linePoints(record, line) };
  const priced = slotsFor(positions).map((cell) => ({ position: positionOfSlot(cell), ...scoreMatch(record, set, cell) }));
  let best: (typeof priced)[number] | undefined;
  for (const each of priced) {
    if (each.total !== null && (best === undefined || each.total > best.total!)) best = each;
  }
  if (best !== undefined) return { scoredAs: "bestPosition", ...best };
  return { scoredAs: "bestPosition", position: null, ...unpricedIn(set) };
}

/** His points for one match in a classic league: classic's own set at his line's row, whatever slot
 *  he fills (spec/22 `S22.13`, `S22.19`), with no role; every figure null while he has no line. */
function linePoints(record: MatchStats | null, line: Line | null): MatchPoints & { position: null } {
  return { position: null, ...(line === null ? unpricedIn(CLASSIC_SCORING) : scoreMatch(record, CLASSIC_SCORING, line)) };
}

/** Every figure of `set` null, as a match not yet priced shows. */
const unpricedIn = (set: ScoringSet): MatchPoints => ({ total: null, categories: set.rules.map((rule) => ({ stat: rule.stat, points: null })) });

/** The positions his card can price his base points at (spec/12, The player card: "a switch/toggle"
 *  for "all his main positions", Craig, 31 Oct 2026), back to front as POSITIONS lists them. Only a
 *  slot's position has a price (spec/14): SS has none until how a slot becomes SS is grilled. */
export function cardPositions(positions: readonly Position[]): SlotPosition[] {
  return positions
    .filter((position): position is SlotPosition => (SLOT_POSITIONS as readonly Position[]).includes(position))
    .toSorted((one, other) => positionRank(one) - positionRank(other));
}

/** The cell his points at `position` are priced in: the first in ALL_CELLS whose slot is that
 *  position. Every position's slots lie in one area, and a rule is priced by area and position
 *  alone (priced.ts's priceFor), so every such cell would price him the same. */
export function cellAt(position: SlotPosition): Cell {
  const cell = ALL_CELLS.find((each) => positionOfSlot(each) === position);
  if (cell === undefined) throw new Error(`No cell of the pitch is a ${position} slot`);
  return cell;
}

/** His base points for one match under `set` at `position`: what he did, with no role (SPEC.md,
 *  base points). `record` is null while his whole record hasn't arrived, and every figure is then
 *  null. */
export function pointsAt(record: MatchStats | null, set: ScoringSet, position: SlotPosition): MatchPoints & { position: SlotPosition } {
  return { position, ...scoreMatch(record, set, cellAt(position)) };
}

/** His base points in one match at each of his card's positions (cardPositions), in its order, or,
 *  when none of his positions has a price, once at his best position (cardPoints). The first is
 *  where his card opens, and what the match page shows for a man in no lineup (#771), so the two
 *  agree. Each match costs one pricing a position. In a classic league, once, by his line. */
export function basePoints(record: MatchStats | null, set: ScoringSet, positions: readonly Position[], line?: CardLine): (MatchPoints & { position: SlotPosition | null })[] {
  if (line !== undefined) return [linePoints(record, line)];
  const pricedAt = cardPositions(positions);
  if (pricedAt.length === 0) return [cardPoints(record, set, positions)];
  return pricedAt.map((position) => pointsAt(record, set, position));
}

/** His matches' base points added up at each position, by position: what each would give him at
 *  it. A match whose stats are null (his whole record hasn't arrived) adds nothing, and a player
 *  with no match has none. The season rows' sums, this season's and last's. */
export function pointsAtEveryPosition(matches: Iterable<{ stats: MatchStats | null; set: ScoringSet }>): Record<string, number> {
  return summedAt(matches, POSITIONS, ({ stats, set }, position) => basePoints(stats, set, [position])[0].total);
}

/** His matches' base points added up at each line under classic's own set, by line, as a classic
 *  league prices him (spec/22 `S22.13`, `S22.19`): pointsAtEveryPosition's sums for its lists. */
export function pointsAtEveryLine(matches: Iterable<MatchStats | null>): Record<string, number> {
  return summedAt(matches, LINE_NAMES, (stats, line) => scoreMatch(stats, CLASSIC_SCORING, line).total);
}

/** Each match's points at each of `places` added up in tenths, by place; a null price adds nothing. */
function summedAt<Match, Place extends string>(matches: Iterable<Match>, places: readonly Place[], price: (match: Match, place: Place) => number | null): Record<string, number> {
  const sums: Record<string, number> = {};
  for (const match of matches) {
    for (const place of places) {
      const points = price(match, place);
      if (points !== null) sums[place] = inTenths((sums[place] ?? 0) + points);
    }
  }
  return sums;
}

/** The one position basePoints prices him at where his card opens: the first of cardPositions, or,
 *  with none of his positions priced (only SS has no price), his first, at his best for it, as
 *  basePoints(record, set, [it]) gives. Null with no position, where every match is null. */
export function cardOpensAt(positions: readonly Position[]): Position | null;
/** The same of a player's positions as his league shows them: in a classic one, his line. */
export function cardOpensAt(positions: readonly LeaguePosition[]): LeaguePosition | null;
export function cardOpensAt(positions: readonly LeaguePosition[]): LeaguePosition | null {
  // One of one opens at it: only a player of several of our positions, never a line, has a first priced one to find.
  return positions.length > 1 ? (cardPositions(ourPositions(positions))[0] ?? positions[0]!) : (positions[0] ?? null);
}

/** Whether `rule` gives points at `position` at all: a value, a count's points or a band that isn't
 *  0 there. The card's game log shows a column for each category that does at the position its
 *  switch is on, "so strikers don't see CS" (spec/12; Craig, 7 Nov 2026). */
export function scoresAt(rule: ScoringRule, position: SlotPosition): boolean {
  return scoresIn(rule, cellAt(position));
}

/** Whether `rule` gives points at `cell`'s area and slot position at all. */
function scoresIn(rule: ScoringRule, cell: Cell): boolean {
  const { area } = cell;
  const position = positionOfSlot(cell);
  switch (rule.shape) {
    case "perAction":
      return priceFor(rule.values, area, position) !== 0;
    case "perCount":
      return priceFor(rule.values, area, position).points !== 0;
    case "bands":
      return priceFor(rule.values, area, position).some(({ points }) => points !== 0);
  }
}

/** The game log's scoring columns (playerCard.ts): the set's categories but minutes, which has its
 *  own, each by short code and full name, saying whether it scores at each of `pricedAt`, or, with
 *  none priced (only SS has no price), at any slot's position, as basePoints then prices him at his
 *  best. In a classic league, classic's set's, at his line, or every one while he has none. */
export function logCategories(siteSet: ScoringSet, pricedAt: readonly SlotPosition[], line?: CardLine) {
  const set = cardSet(siteSet, line !== undefined);
  const scoring = (rule: ScoringRule): boolean[] => {
    if (line !== undefined) return [line === null || scoresIn(rule, LINE_CELL[line])];
    return pricedAt.length === 0 ? [SLOT_POSITIONS.some((position) => scoresAt(rule, position))] : pricedAt.map((position) => scoresAt(rule, position));
  };
  return set.rules.filter((rule) => rule.stat !== MINUTES_STAT).map((rule) => ({ ...statColumnOf(rule.stat, set.ownStats), scoresAt: scoring(rule) }));
}

/** One cell for each slot these positions may stand in: a rule is priced by the slot's area and
 *  position alone (priced.ts's priceFor), so cells alike in both score alike. Slots that are
 *  one of his own positions come first, so a tie names his own: a winger who would score the same
 *  at CAM is best at W. Then back to front. */
function slotsFor(positions: readonly Position[]): Cell[] {
  const seen = new Set<string>();
  const cells: Cell[] = [];
  for (const cell of ALL_CELLS) {
    const key = `${cell.area} ${positionOfSlot(cell)}`;
    if (!playsCell(positions, cell) || seen.has(key)) continue;
    seen.add(key);
    cells.push(cell);
  }
  const own = (cell: Cell) => (positions.includes(positionOfSlot(cell)) ? 0 : 1);
  return cells.toSorted((one, other) => own(one) - own(other));
}

/** His place among these players' season points, for the card's rank at a position
 *  (positionRank.ts; #1027): ties share the higher place (rankAmong). Null when he isn't among them
 *  or has no points. */
export function rankOfPlayer(players: readonly { playerId: number; points: number | null }[], playerId: number): number | null {
  const his = players.find((man) => man.playerId === playerId)?.points ?? null;
  if (his === null) return null;
  return rankAmong(his, players.flatMap(({ points }) => (points === null ? [] : [points])));
}
