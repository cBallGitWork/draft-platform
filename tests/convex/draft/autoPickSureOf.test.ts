import { describe, expect, test } from "vitest";
import { autoPickOrder } from "../../../convex/draft/autoPickOrder";
import { fillsSureOf } from "../../../convex/draft/draftLegal";
import type { Position } from "../../../convex/positions/positionTables";

// For auto-pick, a squad with no striker or no centre-back is short of one too, whatever its
// formations or minimums say; not in a classic league (spec/04, Auto-pick; Craig, 1 Jan 2027: "Yep
// keep building"; S04.78). After the second playtest, two auto-picked squads had wingers for
// forwards and no striker.

const draftedAt = (...positions: Position[]) => ({ positions });
/** Wingers up front, full-backs and a centre-back at the back: no striker. */
const WINGERS_UP_FRONT = ["GK", "GK", "CB", "FB", "FB", "CM", "CM", "W", "W", "W"].map((position) => draftedAt(position as Position));
/** Six full-backs and no centre-back, as one playtest squad had. */
const NO_CENTRE_BACK = [draftedAt("GK"), ...Array.from({ length: 6 }, () => draftedAt("FB")), draftedAt("CM"), draftedAt("ST")];

const WIDE_MAN = { playerId: 1, name: "Winger" };
const CENTRE_FORWARD = { playerId: 2, name: "Striker" };
const POSITIONS_OF = new Map<number, Position[]>([
  [WIDE_MAN.playerId, ["W"]],
  [CENTRE_FORWARD.playerId, ["ST"]],
]);
/** The winger is ranked above the striker. */
const RANKED = [WIDE_MAN.playerId, CENTRE_FORWARD.playerId];

/** Auto-pick's order for a team with `squad`, `queue` first, the rest by the admin's ranking. */
function orderFor(squad: readonly { positions: readonly Position[] }[], queue: number[] = [], classic = false) {
  const sure = fillsSureOf(squad, classic);
  const fill = new Set([...POSITIONS_OF].filter(([, positions]) => sure({ positions })).map(([code]) => code));
  return autoPickOrder([WIDE_MAN, CENTRE_FORWARD], { queue, doNotDraft: [] }, RANKED, new Map(), [], { fill, thirdKeepers: new Set() });
}

describe("auto-pick makes sure of a striker and a centre-back (S04.78)", () => {
  test("S04.78: a squad whose forwards are all wingers takes a striker next, ahead of a better-ranked winger", () => {
    expect(orderFor(WINGERS_UP_FRONT)).toEqual([CENTRE_FORWARD.playerId, WIDE_MAN.playerId]);
  });

  test("S04.78: a squad with no centre-back counts a centre-back as filling a place, and nothing else", () => {
    const sure = fillsSureOf(NO_CENTRE_BACK, false);
    expect(sure(draftedAt("CB"))).toBe(true);
    for (const other of ["FB", "WB", "ST", "W", "CM", "GK"] as const) expect(sure(draftedAt(other))).toBe(false);
  });

  test("S04.78: a squad with a striker and a centre-back is short of neither", () => {
    const sure = fillsSureOf([...WINGERS_UP_FRONT, draftedAt("ST")], false);
    for (const each of ["ST", "CB"] as const) expect(sure(draftedAt(each))).toBe(false);
  });

  test("S04.78: a queued man still goes first", () => {
    expect(orderFor(WINGERS_UP_FRONT, [WIDE_MAN.playerId])).toEqual([WIDE_MAN.playerId, CENTRE_FORWARD.playerId]);
  });

  test("S04.78: a classic league is unchanged", () => {
    expect(orderFor(WINGERS_UP_FRONT, [], true)).toEqual(RANKED);
    expect(fillsSureOf(NO_CENTRE_BACK, true)(draftedAt("CB"))).toBe(false);
  });
});
