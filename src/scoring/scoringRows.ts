// A scoring set as the Table page's Scoring tab lists it (spec/12 S12.19; docs/design/approved/table,
// 1440-scoring.png), pure: a row for each thing a player can score by, so a band rule is a row for
// each of its bands ("Minutes, 60 or more", "Minutes, 1 to 59"), with what it is worth in each
// position. What a rule means is the scorer's (convex/scoring/scoring.ts); this only reads it.

import { AREA_OF_POSITION, AREAS, SLOT_POSITIONS, type Area, type SlotPosition } from "../../convex/lineup/pitch";
import { categoryName } from "../../convex/scoring/categories";
import type { Priced } from "../../convex/scoring/priced";
import type { Band, PointsLimit } from "../../convex/scoring/scoringSet";
import {
  ASSISTS,
  CLEAN_SHEETS,
  GOALS,
  GOALS_CONCEDED,
  MINUTES_STAT,
  OWN_GOALS,
  PENALTIES_MISSED,
  PENALTIES_SAVED,
  RED_CARDS,
  SAVES,
  YELLOW_CARDS,
} from "../../convex/scoring/statKeys";
import { valueAt, type PerCount, type Rule, type Scoring } from "./editing";

/** How many of the stat a row's points are for: each one; every so many; or a band, from one count
 *  to another, `to` null for the highest band, which has no top. */
export type RowCount = { kind: "each" } | { kind: "every"; every: number } | { kind: "band"; from: number; to: number | null };

/** What a row is worth in an area: one value, or, where the set prices the area's positions apart
 *  (spec/14, How a rule scores), each position's own. */
type AreaPoints = { area: Area; points: number } | { area: Area; positions: readonly { position: SlotPosition; points: number }[] };

/** What a player needs before a row counts, and the most and least it can come to in a match: each
 *  value the set gives a position that scores by it, lowest first, none where it sets none. */
type RowTerms = { minutes: readonly number[]; most: readonly number[]; least: readonly number[] };

export type ScoringRow = { key: string; name: string; count: RowCount; areas: readonly AreaPoints[]; terms: RowTerms };

/** The order the approved picture lists the stats in; any other follows, in the set's own order. */
const PICTURE_ORDER: readonly string[] = [
  GOALS,
  ASSISTS,
  CLEAN_SHEETS,
  MINUTES_STAT,
  SAVES,
  PENALTIES_SAVED,
  PENALTIES_MISSED,
  GOALS_CONCEDED,
  YELLOW_CARDS,
  RED_CARDS,
  OWN_GOALS,
];
const placeOf = (stat: string) => {
  const place = PICTURE_ORDER.indexOf(stat);
  return place === -1 ? PICTURE_ORDER.length : place;
};

/** The set's rows, in the picture's order. */
export function scoringRows(scoring: Scoring): ScoringRow[] {
  return scoring.rules
    .map((rule, index) => ({ rule, index }))
    .toSorted((one, other) => placeOf(one.rule.stat) - placeOf(other.rule.stat))
    .flatMap(({ rule, index }) =>
      countsOf(rule).map(({ count, pointsAt }, at) => ({
        key: `${index}-${at}`,
        name: categoryName(rule.stat, scoring.ownStats),
        count,
        areas: AREAS.map((area) => areaPoints(area, pointsAt)),
        terms: termsOf(rule, SLOT_POSITIONS.filter((position) => pointsAt(position) !== 0)),
      })),
    );
}

type PointsAt = (position: SlotPosition) => number;
type Counted = { count: RowCount; pointsAt: PointsAt };

/** The counts a rule's points are for, each with what it is worth in a position. */
function countsOf(rule: Rule): Counted[] {
  switch (rule.shape) {
    case "perAction":
      return [{ count: { kind: "each" }, pointsAt: (position) => valueAt(rule.values, position) }];
    case "perCount":
      return everyCounts(rule.values);
    case "bands":
      return bandCounts(rule.values, rule.stack);
  }
}

/** "Every 3": a row for each count the positions that score by it are priced at. */
function everyCounts(values: Priced<PerCount>): Counted[] {
  const prices = SLOT_POSITIONS.map((position) => valueAt(values, position));
  const scoring = prices.filter(({ points }) => points !== 0);
  return distinct((scoring.length === 0 ? prices.slice(0, 1) : scoring).map(({ every }) => every)).map((every) => ({
    count: { kind: "every", every },
    pointsAt: (position) => {
      const price = valueAt(values, position);
      return price.every === every ? price.points : 0;
    },
  }));
}

/** A row for each count any position's bands start at, the highest first: what a player who gets
 *  that far has earned, every band he has reached when they stack. */
function bandCounts(values: Priced<readonly Band[]>, stack: boolean): Counted[] {
  const starts = distinct(SLOT_POSITIONS.flatMap((position) => valueAt(values, position).map(({ atLeast }) => atLeast))).reverse();
  return starts.map((from, index) => ({
    count: { kind: "band", from, to: index === 0 ? null : starts[index - 1]! - 1 },
    pointsAt: (position) => {
      const reached = valueAt(values, position)
        .filter(({ atLeast }) => atLeast <= from)
        .toSorted((one, other) => other.atLeast - one.atLeast);
      return (stack ? reached : reached.slice(0, 1)).reduce((total, { points }) => total + points, 0);
    },
  }));
}

function areaPoints(area: Area, pointsAt: PointsAt): AreaPoints {
  const positions = SLOT_POSITIONS.filter((position) => AREA_OF_POSITION[position] === area).map((position) => ({ position, points: pointsAt(position) }));
  const [first] = positions;
  return positions.every(({ points }) => points === first!.points) ? { area, points: first!.points } : { area, positions };
}

function termsOf(rule: Rule, positions: readonly SlotPosition[]): RowTerms {
  const { limit, minMinutes } = rule;
  const ends = (end: keyof PointsLimit) => (limit === undefined ? [] : distinct(positions.map((position) => valueAt<PointsLimit>(limit, position)[end]).filter((points) => points !== null)));
  return {
    minutes: minMinutes === undefined ? [] : distinct(positions.map((position) => valueAt(minMinutes, position)).filter((minutes) => minutes > 0)),
    most: ends("max"),
    least: ends("min"),
  };
}

/** Each number once, lowest first. */
const distinct = (numbers: readonly number[]) => [...new Set(numbers)].toSorted((one, other) => one - other);
