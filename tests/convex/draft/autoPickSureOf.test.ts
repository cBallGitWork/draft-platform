import { describe, expect, test } from "vitest";
import { autoPickOrder } from "../../../convex/draft/autoPickOrder";
import { fillsSureOf } from "../../../convex/draft/draftLegal";
import type { Position } from "../../../convex/positions/positionTables";

// For auto-pick, a squad with no striker or no centre-back is short of one too, whatever its
// formations or minimums say; not in a classic league (spec/04, Auto-pick; Craig, 1 Jan 2027: "Yep
// keep building"; S04.78). After the second playtest, two auto-picked squads had wingers for
// forwards and no striker.

const at = (...positions: Position[]) => ({ positions });
/** Wingers up front, full-backs and a centre-back at the back: no striker. */
const WINGERS_UP_FRONT = [at("GK"), at("GK"), at("CB"), at("FB"), at("FB"), at("CM"), at("CM"), at("W"), at("W"), at("W")];
/** Six full-backs and no centre-back, as one playtest squad had. */
const NO_CENTRE_BACK = [at("GK"), ...Array.from({ length: 6 }, () => at("FB")), at("CM"), at("ST")];

const WINGER = { code: 1, name: "Winger" };
const STRIKER = { code: 2, name: "Striker" };
const POSITIONS_OF = new Map<number, Position[]>([
  [WINGER.code, ["W"]],
  [STRIKER.code, ["ST"]],
]);
/** The winger is ranked above the striker. */
const RANKED = [WINGER.code, STRIKER.code];

/** Auto-pick's order for a team with `squad`, `queue` first, the rest by the admin's ranking. */
function orderFor(squad: readonly { positions: readonly Position[] }[], queue: number[] = [], classic = false) {
  const sure = fillsSureOf(squad, classic);
  const fill = new Set([...POSITIONS_OF].filter(([, positions]) => sure({ positions })).map(([code]) => code));
  return autoPickOrder([WINGER, STRIKER], { queue, doNotDraft: [] }, RANKED, new Map(), [], { fill, thirdKeepers: new Set() });
}

describe("auto-pick makes sure of a striker and a centre-back (S04.78)", () => {
  test("S04.78: a squad whose forwards are all wingers takes a striker next, ahead of a better-ranked winger", () => {
    expect(orderFor(WINGERS_UP_FRONT)).toEqual([STRIKER.code, WINGER.code]);
  });

  test("S04.78: a squad with no centre-back counts a centre-back as filling a place, and nothing else", () => {
    const sure = fillsSureOf(NO_CENTRE_BACK, false);
    expect(sure(at("CB"))).toBe(true);
    for (const other of ["FB", "WB", "ST", "W", "CM", "GK"] as const) expect(sure(at(other))).toBe(false);
  });

  test("S04.78: a squad with a striker and a centre-back is short of neither", () => {
    const sure = fillsSureOf([...WINGERS_UP_FRONT, at("ST")], false);
    for (const each of ["ST", "CB"] as const) expect(sure(at(each))).toBe(false);
  });

  test("S04.78: a queued man still goes first", () => {
    expect(orderFor(WINGERS_UP_FRONT, [WINGER.code])).toEqual([WINGER.code, STRIKER.code]);
  });

  test("S04.78: a classic league is unchanged", () => {
    expect(orderFor(WINGERS_UP_FRONT, [], true)).toEqual(RANKED);
    const sure = fillsSureOf(NO_CENTRE_BACK, true);
    expect(sure(at("CB"))).toBe(false);
  });
});
