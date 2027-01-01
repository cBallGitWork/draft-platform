// A change of formation brings a fit man on before one who is out, though he or a starter then stands
// out of position for it (spec/05 `S05.90`, `S05.107`; Craig, 1 Jan 2027, after Sian's 4-2-3-1 started
// Reece James at DM with Foden fit on her bench).

import { describe, expect, it } from "vitest";
import type { Position } from "../../../../convex/positions/positionTables";
import type { EditedLineup } from "../../../../src/myTeam/tactics/lineupEdits";
import { reshaped } from "../../../../src/myTeam/tactics/reshape";
import { presetCells } from "../../../support/convex/lineup.harness";

/** Sian's side, each man's code his slot in her 4-4-2 and then the bench. */
const [RAYA, LEFT, SALIBA, KONATE, RIGHT, GORDON, JENSEN, RICE, SAKA, MATETA, HAALAND, JAMES, FODEN] = Array.from({ length: 13 }, (_, index) => index + 1);
const POSITIONS: Record<number, Position[]> = {
  [RAYA]: ["GK"], [LEFT]: ["FB"], [SALIBA]: ["CB"], [KONATE]: ["CB"], [RIGHT]: ["FB"],
  [GORDON]: ["W"], [JENSEN]: ["CM", "CAM"], [RICE]: ["CDM", "CM"], [SAKA]: ["W"],
  [MATETA]: ["ST"], [HAALAND]: ["ST"],
  [JAMES]: ["FB", "CDM"], [FODEN]: ["CAM"],
};
const positionsOf = (playerCode: number) => POSITIONS[playerCode];
const HERS = { starters: presetCells("4-4-2").map((cell, index) => ({ playerCode: index + 1, ...cell })), bench: [JAMES, FODEN] };
const to4231 = (out: readonly number[], draft = HERS) => reshaped(draft, presetCells("4-2-3-1"), { positionsOf, isOut: (playerCode) => out.includes(playerCode) }, () => []);
const codes = ({ starters }: EditedLineup) => starters.map(({ playerCode }) => playerCode);
const areaOf = ({ starters }: EditedLineup, code: number) => starters.find(({ playerCode }) => playerCode === code)?.area;

describe("S05.107 a fit man comes on before one who is out", () => {
  it("S05.107 S05.90 Sian's 4-4-2 to 4-2-3-1 starts Foden at AM, and Reece James, who is out, stays on the bench", () => {
    const after = to4231([JAMES]);
    expect(after.starters).toHaveLength(11);
    expect(areaOf(after, FODEN)).toBe("attackingMidfield");
    expect(areaOf(after, JENSEN)).toBe("defensiveMidfield");
    expect(after.bench).toContain(JAMES);
  });

  it("S05.107 S05.102 the men already on stay on before either, one who is out among them", () => {
    const after = to4231([JAMES, SAKA]);
    expect(codes(after)).toContain(SAKA);
    expect(codes(after)).toContain(FODEN);
    // Only one of her two strikers fits the shape.
    expect(HERS.starters.filter(({ playerCode }) => !codes(after).includes(playerCode))).toHaveLength(1);
  });

  it("S05.107 a man who is out still comes on where no fit man can stand", () => {
    const after = to4231([JAMES], { ...HERS, bench: [JAMES] });
    expect(after.starters).toHaveLength(11);
    expect(codes(after)).toContain(JAMES);
  });

  it("S05.107 a man short already, with every starter kept, it is still the fit man who comes on", () => {
    // No starter goes, so only the man who comes on is in question.
    const ten = { ...HERS, starters: HERS.starters.filter(({ playerCode }) => playerCode !== MATETA) };
    const after = to4231([JAMES], ten);
    expect(after.starters).toHaveLength(11);
    expect(codes(after)).toContain(FODEN);
    expect(after.bench).toEqual([JAMES]);
  });

  it("S05.107 with everyone fit, each man who comes on still plays his slot first", () => {
    const after = to4231([]);
    expect(after.starters).toHaveLength(11);
    expect(codes(after)).toContain(JAMES);
    expect(after.bench).toContain(FODEN);
  });
});
