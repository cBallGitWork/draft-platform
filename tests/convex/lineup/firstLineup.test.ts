import { describe, expect, test } from "vitest";
import { firstLineup, keptOnBenchOf, withDroppedRoles, type FirstLineup, type FirstLineupRules } from "../../../convex/lineup/firstLineup";
import { lineupProblems } from "../../../convex/lineup/lineup";
import { byPitchOrder, isOutOfPosition } from "../../../convex/lineup/pitch";
import type { RoleStars } from "../../../convex/shared/starsShape";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import type { Position } from "../../../convex/positions/positionTables";
import { KEEPER_CELL, openLimits, pickedInOrder, presetNamed } from "../../support/convex/lineup.harness";
import { seededRandom } from "../../support/seededDraw";

// A team's first lineup (spec/05, The pitch; #637, #836): each pick goes onto the pitch as it is
// made, into the deepest open 4-4-2 slot of his own position, else the deepest he can play
// (S05.89), or onto the bench in pick order; if the
// 4-4-2 leaves a slot empty, the first preset the squad fills within the league's area limits.
// A classic league's is firstLineup.classic.test.ts.

/** The league's presets in spec/05's order, under limits that refuse nothing. */
const RULES: FirstLineupRules = { ...openLimits(), presets: FIRST_PRESETS };
/** A league with no preset to fall back on: only the 4-4-2's own rule is in play. */
const NO_FALLBACK: FirstLineupRules = { ...openLimits(), presets: [] };

const BACK_FOUR = (["left", "leftCentre", "rightCentre", "right"] as const).map((lane) => ({ area: "defence", lane }) as const);
/** The back four's two centre-back slots, left to right. */
const CENTRE_BACKS = BACK_FOUR.slice(1, 3);
const FLAT_FOUR = (["left", "leftCentre", "rightCentre", "right"] as const).map((lane) => ({ area: "midfield", lane }) as const);
const STRIKE_PAIR = (["leftCentre", "rightCentre"] as const).map((lane) => ({ area: "attack", lane }) as const);

/** Each code in the cells, in order. */
const standing = (codes: number[], cells: readonly { area: string; lane: string }[]) =>
  codes.map((playerCode, index) => ({ playerCode, ...cells[index] }));

describe("each pick goes onto the 4-4-2 as it is made", () => {
  test("a full squad fills the 4-4-2 in the order it was picked, the rest on the bench in that order", () => {
    const { order, positions } = pickedInOrder(
      [1, ["ST"]], [2, ["GK"]], [3, ["CB"]], [4, ["FB"]], [5, ["CM"]], [6, ["CB"]], [7, ["WM"]], [8, ["ST"]],
      [9, ["GK"]], [10, ["CB"]], [11, ["CM"]], [12, ["WM"]], [13, ["FB"]], [14, ["ST"]], [15, ["CM"]],
    );
    expect(firstLineup(order, positions, RULES)).toEqual({
      starters: [
        { playerCode: 2, ...KEEPER_CELL },
        ...standing([4, 3, 6, 10], BACK_FOUR),
        ...standing([7, 5, 11, 12], FLAT_FOUR),
        ...standing([1, 8], STRIKE_PAIR),
      ],
      bench: [9, 13, 14, 15],
    });
  });

  test("a player who plays two areas goes into the deepest he can: a wing back the back four", () => {
    const { order, positions } = pickedInOrder([1, ["WB"]], [2, ["WM"]]);
    expect(firstLineup(order, positions, RULES)).toEqual({
      starters: [{ playerCode: 1, ...BACK_FOUR[0] }, { playerCode: 2, ...FLAT_FOUR[0] }],
      bench: [],
    });
  });

  test("S05.89 a pick goes into a slot of his own position first, whoever was picked before him", () => {
    const { order, positions } = pickedInOrder([1, ["CB"]], [2, ["FB"]], [3, ["CB"]], [4, ["FB"]]);
    expect(firstLineup(order, positions, RULES).starters).toEqual(standing([2, 1, 3, 4], BACK_FOUR));
  });

  test("a fifth striker goes on the bench, behind the others benched before him", () => {
    const { order, positions } = pickedInOrder([1, ["ST"]], [2, ["ST"]], [3, ["ST"]], [4, ["CM"]], [5, ["ST"]], [6, ["ST"]]);
    expect(firstLineup(order, positions, RULES)).toEqual({
      starters: [...standing([4], FLAT_FOUR.slice(1)), ...standing([1, 2], STRIKE_PAIR)],
      bench: [3, 5, 6],
    });
  });

  test("a slot nobody can play stays empty, and only a keeper goes in goal", () => {
    const { order, positions } = pickedInOrder([1, ["CB"]], [2, ["CB"]]);
    expect(firstLineup(order, positions, RULES)).toEqual({ starters: standing([1, 2], CENTRE_BACKS), bench: [] });
  });

  test("a player with no positions yet, or none known, sits on the bench", () => {
    expect(firstLineup([1, 2], new Map([[1, []]]), RULES)).toEqual({ starters: [], bench: [1, 2] });
  });

  test("an empty squad has an empty lineup", () => {
    expect(firstLineup([], new Map(), RULES)).toEqual({ starters: [], bench: [] });
  });

  const DRAWN_POSITIONS: Position[][] = [["GK"], ["CB"], ["FB"], ["WB"], ["CM"], ["WM"], ["ST"], ["SS"], ["CB", "CDM"], ["WM", "W"], []];
  const SQUADS = 200;
  const SQUAD_SIZE = 18;

  test("placed one at a time, each pick lands where the whole sequence puts him, and no earlier pick moves", () => {
    for (let seed = 1; seed <= SQUADS; seed++) {
      const random = seededRandom(seed);
      const players = Array.from({ length: SQUAD_SIZE }, (_, index) => [index + 1, random.oneOf(DRAWN_POSITIONS)] as [number, Position[]]);
      const { order, positions } = pickedInOrder(...players);
      let before: FirstLineup = { starters: [], bench: [] };
      order.forEach((playerCode, index) => {
        const after = firstLineup(order.slice(0, index + 1), positions, NO_FALLBACK);
        const added = after.starters.filter((starter) => starter.playerCode === playerCode);
        expect(after.starters.filter((starter) => starter.playerCode !== playerCode), `seed ${seed}, pick ${index + 1}`).toEqual(before.starters);
        expect(after.bench).toEqual(added.length === 0 ? [...before.bench, playerCode] : before.bench);
        before = after;
      });
      expect(before).toEqual(firstLineup(order, positions, NO_FALLBACK));
    }
  });
});

describe("a squad that leaves a 4-4-2 slot empty takes the first preset it fills", () => {
  test("a full-back and wide midfielder who would leave the midfield a man short fills it, in the league's 4-4-2", () => { // one-home-ok: a test's name, not the screen's words
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["FB", "WM"]], [3, ["CB"]], [4, ["CB"]], [5, ["CB"]], [6, ["CB"]], [7, ["CM"]], [8, ["CM"]], [9, ["WM"]], [10, ["ST"]], [11, ["ST"]],
    );
    expect(firstLineup(order, positions, NO_FALLBACK).starters).toHaveLength(10);
    expect(firstLineup(order, positions, RULES)).toEqual({
      starters: [
        { playerCode: 1, ...KEEPER_CELL },
        ...standing([5, 3, 4, 6], BACK_FOUR),
        ...standing([2, 7, 8, 9], FLAT_FOUR),
        ...standing([10, 11], STRIKE_PAIR),
      ],
      bench: [],
    });
  });

  /** Three centre backs and two wide midfielders: no 4-4-2, but a 3-4-1-2. */
  const BACK_THREE_SQUAD = pickedInOrder(
    [1, ["GK"]], [2, ["CB"]], [3, ["CB"]], [4, ["CB"]], [5, ["WM"]], [6, ["CM"]], [7, ["CM"]], [8, ["WM"]], [9, ["CAM"]], [10, ["ST"]], [11, ["ST"]], [12, ["ST"]],
  );

  test("the first preset in the league's order the squad fills, the rest on the bench in pick order", () => {
    const { order, positions } = BACK_THREE_SQUAD;
    const threeFourOneTwo = presetNamed("3-4-1-2").cells;
    expect(firstLineup(order, positions, RULES)).toEqual({
      starters: standing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], threeFourOneTwo),
      bench: [12],
    });
  });

  test("a preset outside the league's area limits is passed over: with none left, the 4-4-2 keeps its gaps", () => {
    const { order, positions } = BACK_THREE_SQUAD;
    // Only three centre backs: every preset the squad fills has a back three.
    const aBackFour: FirstLineupRules = { ...openLimits({ defence: { minimum: 4, maximum: 5 } }), presets: FIRST_PRESETS };
    expect(firstLineup(order, positions, aBackFour)).toEqual(firstLineup(order, positions, NO_FALLBACK));
    // The 4-4-2's one gap is in its back four: its midfield is full.
    expect(firstLineup(order, positions, aBackFour).starters).toHaveLength(10);
  });

  test("a league with no rules yet has only the 4-4-2", () => {
    const { order, positions } = BACK_THREE_SQUAD;
    expect(firstLineup(order, positions, null)).toEqual(firstLineup(order, positions, NO_FALLBACK));
  });
});

describe("S05.103 a squad no preset fills naturally", () => {
  /** Nobody who plays up front, which every preset wants. */
  const NO_STRIKER = pickedInOrder(
    [1, ["GK"]], [2, ["CB"]], [3, ["CB"]], [4, ["CB"]], [5, ["CB"]], [6, ["CM"]], [7, ["CM"]], [8, ["W"]], [9, ["W"]], [10, ["W"]], [11, ["W"]], [12, ["W"]],
  );

  test("S05.103 takes the first in the league's order it fills with men out of position, as few as it needs, the earlier picks first", () => {
    const { order, positions } = NO_STRIKER;
    const first = firstLineup(order, positions, RULES);
    expect(first.starters.map(({ area, lane }) => ({ area, lane }))).toEqual([...presetNamed("4-4-2").cells].sort(byPitchOrder));
    expect(first.starters.filter((starter) => isOutOfPosition(positions.get(starter.playerCode)!, starter))).toHaveLength(2);
    expect(first.bench).toEqual([12]);
  });

  test("S05.103 a man kept on the bench doesn't fill in, and a squad short of a keeper keeps its gap", () => {
    const { order, positions } = NO_STRIKER;
    expect(firstLineup(order, positions, RULES, new Set([12])).bench).toEqual([12]);
    expect(firstLineup(order, positions, RULES, new Set([11, 12])).starters.length).toBeLessThan(11);
    expect(firstLineup(order.slice(1), positions, RULES).starters.length).toBeLessThan(11);
  });
});

describe("a full 4-4-2 the league's rules refuse gives way to the first preset they allow (S05.49)", () => {
  /** A full 4-4-2, two holding men, two wingers and a number ten. */
  const FULL = pickedInOrder(
    [1, ["GK"]], [2, ["FB"]], [3, ["CB"]], [4, ["CB"]], [5, ["FB"]], [6, ["WM"]], [7, ["CM"]], [8, ["CM"]], [9, ["WM"]], [10, ["ST"]], [11, ["ST"]],
    [12, ["CDM"]], [13, ["CDM"]], [14, ["W"]], [15, ["W"]], [16, ["CAM"]],
  );

  test("outside the league's area limits: a preset inside them", () => {
    const { order, positions } = FULL;
    const aHoldingMan: FirstLineupRules = { ...openLimits({ defensiveMidfield: { minimum: 1, maximum: 5 } }), presets: FIRST_PRESETS };
    const first = firstLineup(order, positions, aHoldingMan);
    expect(lineupProblems(first, positions, aHoldingMan)).toEqual([]);
    expect(first).not.toEqual(firstLineup(order, positions, NO_FALLBACK));
  });

  test("S05.103 one the squad fills only out of position, where that is all they allow", () => {
    const { order, positions } = FULL;
    const fiveUpFront: FirstLineupRules = { ...openLimits({ attack: { minimum: 5, maximum: 5 } }), presets: FIRST_PRESETS };
    const first = firstLineup(order, positions, fiveUpFront);
    expect(first.starters).toHaveLength(11);
    // His role is given after (S05.29).
    expect(lineupProblems(first, positions, fiveUpFront).filter(({ kind }) => kind !== "roleNotHis")).toEqual([]);
  });

  test("with no preset inside them either, the full 4-4-2 stands", () => {
    const { order, positions } = FULL;
    const noneAllowed: FirstLineupRules = { ...openLimits({ defence: { minimum: 3, maximum: 5 }, attack: { minimum: 5, maximum: 5 } }), presets: FIRST_PRESETS };
    expect(firstLineup(order, positions, noneAllowed)).toEqual(firstLineup(order, positions, NO_FALLBACK));
  });

  test("a number ten up front stands: his role there is given after (S05.29), so the 4-4-2 he fills is kept", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["FB"]], [3, ["CB"]], [4, ["CB"]], [5, ["FB"]], [6, ["WM"]], [7, ["CM"]], [8, ["CM"]], [9, ["WM"]], [10, ["ST"]], [11, ["CAM"]], [12, ["CDM"]], [13, ["CDM"]], [14, ["CB"]],
    );
    expect(firstLineup(order, positions, RULES)).toEqual(firstLineup(order, positions, NO_FALLBACK));
    expect(firstLineup(order, positions, RULES).bench).toEqual([12, 13, 14]);
  });
});

describe("a pick benched for having no positions stays there once he has some", () => {
  test("he is kept on the bench, and the 4-4-2 slot he could fill stays for a later pick", () => {
    const before = pickedInOrder([1, ["GK"]], [2, []], [3, ["CB"]]);
    const held = firstLineup(before.order, before.positions, RULES);
    expect(held.bench).toEqual([2]);

    const after = pickedInOrder([1, ["GK"]], [2, ["CB"]], [3, ["CB"]], [4, ["CB"]]);
    const kept = keptOnBenchOf(held, after.order, after.positions);
    expect(kept).toEqual(new Set([2]));
    expect(firstLineup(after.order, after.positions, RULES, kept)).toEqual({
      starters: [{ playerCode: 1, ...KEEPER_CELL }, ...standing([3, 4], CENTRE_BACKS)],
      bench: [2],
    });
    // Kept again on the next change, now a later pick holds a slot he could have had.
    const again = firstLineup(after.order, after.positions, RULES, kept);
    expect(keptOnBenchOf(again, after.order, after.positions)).toEqual(new Set([2]));
  });

  test("a pick benched for want of an open slot is not kept: he steps in when a slot opens", () => {
    const { order, positions } = pickedInOrder([1, ["ST"]], [2, ["ST"]], [3, ["ST"]]);
    const held = firstLineup(order, positions, RULES);
    expect(keptOnBenchOf(held, order, positions)).toEqual(new Set());
    // The first striker leaves: the slot he held counts for nobody.
    expect(keptOnBenchOf(held, [2, 3], positions)).toEqual(new Set());
    expect(firstLineup([2, 3], positions, RULES).starters).toEqual(standing([2, 3], STRIKE_PAIR));
  });

  test("a holding man the 4-4-2 has no slot for is not kept, so a preset can use him", () => {
    const { order, positions } = pickedInOrder([1, ["CDM"]], [2, ["GK"]]);
    expect(keptOnBenchOf(firstLineup(order, positions, RULES), order, positions)).toEqual(new Set());
  });

  test("a player kept on the bench fills no preset either", () => {
    const { order, positions } = pickedInOrder(
      [1, ["GK"]], [2, ["CB"]], [3, ["CB"]], [4, ["CB"]], [5, ["WM"]], [6, ["WM"]], [7, ["CM"]], [8, ["CM"]], [9, ["CAM"]], [10, ["ST"]], [11, ["ST"]],
    );
    expect(firstLineup(order, positions, RULES).starters).toHaveLength(11);
    expect(firstLineup(order, positions, RULES, new Set([5]))).toEqual(firstLineup(order, positions, NO_FALLBACK, new Set([5])));
  });
});

describe("each pick goes onto the pitch on his best-star role (spec/05 Roles; #11)", () => {
  const KEEPER = { playerCode: 1, ...KEEPER_CELL } as const;
  const BACK = { playerCode: 2, area: "defence", lane: "left" } as const;
  const SWEEPING: RoleStars[] = [{ area: "goalkeeper", role: "sweeperKeeper", stars: 4 }];
  const ATTACKING: RoleStars[] = [{ area: "defence", role: "defensiveFullBack", stars: 4 }];
  const ratingsOf = (playerCode: number) => (playerCode === KEEPER.playerCode ? SWEEPING : ATTACKING);

  test("placed anew, he is saved on his best role; on the slot's first, none is saved", () => {
    expect(withDroppedRoles({ starters: [KEEPER, BACK], bench: [3] }, ratingsOf, new Map())).toEqual({
      starters: [{ ...KEEPER, role: "sweeperKeeper" }, { ...BACK, role: "defensiveFullBack" }],
      bench: [3],
    });
    expect(withDroppedRoles({ starters: [KEEPER], bench: [] }, () => [], new Map())).toEqual({ starters: [KEEPER], bench: [] });
  });

  test("still in the cell he held, he keeps the role he had there; moved, he starts on his best role again", () => {
    const held = [KEEPER, { ...BACK, role: "overlappingFullBack" }];
    const picked = { starters: [KEEPER, BACK], bench: [] };
    expect(withDroppedRoles(picked, ratingsOf, new Map(), held).starters).toEqual([KEEPER, { ...BACK, role: "overlappingFullBack" }]);
    const moved = { starters: [KEEPER, { ...BACK, lane: "right" as const }], bench: [] };
    expect(withDroppedRoles(moved, ratingsOf, new Map(), held).starters[1]).toEqual({ ...BACK, lane: "right", role: "defensiveFullBack" });
  });
});
