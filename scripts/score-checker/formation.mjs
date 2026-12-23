// What a formation gives its team: the instructions it may play, the ones it starts on, and two at the
// back's prices (spec/05, Team instructions), importing nothing of the site's (values.mjs says why).

import { DEFENCE_AREA } from "./pitch.mjs";
import { TWO_AT_THE_BACK } from "./values.mjs";

const TWO_AT_BACK = 2;
const FIVE_AT_BACK = 5;
/** Press high needs this many up front, attacking midfielders counted (S05.42). */
const UP_FRONT_FEWEST = 2;
const ATTACK = "attack";
const UP_FRONT = ["attackingMidfield", ATTACK];
const FLANKS = ["left", "right"];

const standing = (slots, areas) => slots.filter(({ area }) => areas.includes(area));
const atTheBack = (slots) => standing(slots, [DEFENCE_AREA]).length;
const hasWinger = (slots) => standing(slots, UP_FRONT).some(({ lane }) => FLANKS.includes(lane));

/** The formations each instruction needs, spec/05's table as Craig's answers on #990 (6 Nov 2026) read it:
 *  only the defence row is the back, and width is someone on both flanks ahead of it. The rest play in any. */
const NEEDS = {
  bootItToTheBigMan: (slots) => standing(slots, [ATTACK]).length === 1 && !hasWinger(slots),
  getItWide: (slots) => FLANKS.every((flank) => slots.some(({ area, lane }) => area !== DEFENCE_AREA && lane === flank)),
  gungHo: (slots) => atTheBack(slots) === TWO_AT_BACK,
  pressHigh: (slots) => standing(slots, UP_FRONT).length >= UP_FRONT_FEWEST,
  parkTheBus: (slots) => atTheBack(slots) === FIVE_AT_BACK,
};
const allows = (slots, instruction) => instruction !== undefined && (NEEDS[instruction]?.(slots) ?? true);

const sameShape = (one, other) =>
  one.length === other.length && one.every((cell) => other.some((each) => each.area === cell.area && each.lane === cell.lane));

/**
 * What a team in these slots plays: its two `instructions`, and `backLine`, two at the back's prices or
 * null. Each instruction is the manager's `picked` one, or the formation's own where he picked none or the
 * formation no longer allows it (S05.41). `presets` are the league's.
 */
export function formationOf(slots, picked, presets) {
  const preset = presets.find(({ cells }) => sameShape(cells, slots));
  // The first pairs, for a formation the league holds none for (Craig, 6 Nov 2026, on #990).
  const first = {
    attacking: atTheBack(slots) === TWO_AT_BACK ? "gungHo" : "playOutFromTheBack",
    defensive: atTheBack(slots) === FIVE_AT_BACK ? "parkTheBus" : "keepItTightEarly",
  };
  const played = (side) => [picked?.[side], preset?.instructions?.[side], first[side]].find((each) => allows(slots, each));
  const firstBackLine = atTheBack(slots) === TWO_AT_BACK ? TWO_AT_THE_BACK : null;
  const backLine = preset?.backLine === undefined ? firstBackLine : preset.backLine;
  return { instructions: [played("attacking"), played("defensive")], backLine: preset === undefined ? null : backLine };
}
