// One player's points in one match, worked out from spec/14 (How a rule scores) and spec/05 (Roles,
// Team instructions), importing nothing of the site's (values.mjs says why).

import { DEFENCE_AREA, KEEPER_AREA, ownSlots, positionOf } from "./pitch.mjs";
import { STAT } from "./values.mjs";

/** Goes by the club's half-time score, for men who started the match only (S05.16; Craig's answer on
 *  #990: "for anyone who started"). */
const STARTERS_ONLY_INSTRUCTION = "keepItTightEarly";
/** Points are kept in tenths, so a total never drifts (spec/14). */
const TENTHS = 10;
export const inTenths = (points) => Math.round(points * TENTHS) / TENTHS || 0;
/** Takes out what adding decimals leaves behind, so 40 passes at 0.1 reach a bar of 4. */
const EXACT = 1e6;
const exact = (amount) => Math.round(amount * EXACT) / EXACT;

/** What a value is in this slot: the same for all, by area or by position. */
function valueAt(priced, slot) {
  if ("all" in priced) return priced.all;
  if ("byArea" in priced) return priced.byArea[slot.area];
  return priced.byPosition[positionOf(slot)];
}

const weighted = (count, parts) => exact(parts.reduce((sum, { stat, weight }) => sum + weight * count(stat), 0));

/** How many of each stat he had: a stat his record leaves out is 0, and one of the set's own is its
 *  parts added up. A second yellow is a sending-off and nothing more (S14.27). */
function counter(stats, set) {
  const sentOffForTwo = (stats[STAT.secondYellows] ?? 0) > 0;
  const fed = (stat) => {
    if (sentOffForTwo && stat === STAT.yellows) return 0;
    if (sentOffForTwo && stat === STAT.reds) return 1;
    return stats[stat] ?? 0;
  };
  return (stat) => {
    const own = set.ownStats?.find((each) => each.stat === stat);
    if (!own) return fed(stat);
    const made = weighted(fed, own.parts);
    return set.wholePointsOnly ? Math.floor(made) : made;
  };
}

function rulePoints(rule, slot, count) {
  if (rule.minMinutes && count(STAT.minutes) < valueAt(rule.minMinutes, slot)) return 0;
  const done = count(rule.stat);
  const value = valueAt(rule.values, slot);
  let points = 0;
  if (rule.shape === "perAction") points = done * value;
  else if (rule.shape === "perCount") points = Math.trunc(exact(done / value.every)) * value.points;
  else {
    const reached = value.filter(({ atLeast }) => done >= atLeast).sort((one, other) => one.atLeast - other.atLeast);
    points = rule.stack ? reached.reduce((sum, band) => sum + band.points, 0) : (reached.at(-1)?.points ?? 0);
  }
  const limit = rule.limit && valueAt(rule.limit, slot);
  return Math.max(Math.min(points, limit?.max ?? Infinity), limit?.min ?? -Infinity);
}

/** Two at the back reprices its keeper's and defence's clean sheets and goals conceded (S05.19). */
function repriced(rule, slot, backLine) {
  if (!backLine || ![KEEPER_AREA, DEFENCE_AREA].includes(slot.area)) return rule;
  if (rule.stat === STAT.cleanSheets) return { ...rule, values: { all: backLine.cleanSheet } };
  if (rule.stat === STAT.conceded) return { ...rule, shape: "perAction", values: { all: backLine.goalConceded } };
  return rule;
}

const barsReached = ({ parts, bars }, count) => {
  const mix = weighted(count, parts);
  return bars.filter((bar) => mix >= bar).length;
};

function instructionPoints({ lines }, slot, count, costsOnly) {
  return lines.reduce((sum, { positions, stats, every, points, most, minMinutes = 0 }) => {
    if (positions && !positions.includes(positionOf(slot))) return sum;
    if (count(STAT.minutes) < minMinutes) return sum;
    const times = Math.trunc(exact(weighted(count, stats) / every));
    const given = Math.max(Math.min(times * points, most ?? Infinity), -(most ?? Infinity));
    return costsOnly ? sum + Math.min(given, 0) : sum + given;
  }, 0);
}

/** His points in one match out of position: as whichever of his own positions pays him most, with no
 *  role (S06.21). */
export const outOfPositionPoints = (record, set, positions, { instructions, backLine }) =>
  Math.max(...ownSlots(positions).map((slot) => matchPoints(record, set, { slot, instructions, backLine, costsOnly: true })));

/**
 * His points in one match he played. `slot` is where he stands, `role` what he plays there,
 * `instructions` the keys his team picked, and `backLine` two at the back's prices or null. With
 * `costsOnly` no instruction pays him, though one still costs him (S06.20).
 */
export function matchPoints({ stats, started }, set, { slot, role, instructions = [], backLine = null, costsOnly = false }) {
  const count = counter(stats, set);
  const base = set.rules.reduce((sum, rule) => sum + rulePoints(repriced(rule, slot, backLine), slot, count), 0);
  const played = set.roles?.find((each) => each.role === role);
  const onRole = played ? barsReached(played.bonus, count) - barsReached(played.cost, count) : 0;
  const onInstructions = (set.instructions ?? [])
    .filter(({ instruction }) => instructions.includes(instruction) && (started || instruction !== STARTERS_ONLY_INSTRUCTION))
    .reduce((sum, each) => sum + instructionPoints(each, slot, count, costsOnly), 0);
  return inTenths(base + onRole + onInstructions);
}
