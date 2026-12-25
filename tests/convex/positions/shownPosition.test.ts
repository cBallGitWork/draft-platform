// A position as a manager reads it (spec/06 `S06.13`): DM and AM, not CDM and CAM. Only what is
// printed changes; the stored codes, and so the saved positions and lineups, stay CDM and CAM.

import { describe, expect, test } from "vitest";
import { POSITIONS, shownPosition, shownPositions } from "../../../convex/positions/positionTables";
import { positionLetter } from "../../../convex/positions/positionWarnings";
import { LINE_NAMES } from "../../../convex/shared/lineNames";

describe("S06.13: DM and AM, not CDM and CAM", () => {
  test("every position reads its label, none CDM or CAM", () => {
    expect(POSITIONS.map(shownPosition)).toEqual(["GK", "CB", "FB", "WB", "DM", "CM", "WM", "AM", "W", "SS", "ST"]);
    expect(shownPositions(["CDM", "CM"])).toBe("DM, CM");
  });

  test("the stored codes stay CDM and CAM, so saved league data doesn't change", () => {
    expect(POSITIONS).toContain("CDM");
    expect(POSITIONS).toContain("CAM");
  });

  test("a classic league's lines read as they are, its AM line once", () => {
    expect(LINE_NAMES.map(shownPosition)).toEqual([...LINE_NAMES]);
  });

  test("a position letter in Mail names DM, never CDM", () => {
    const letter = positionLetter({ step: "takenByAdmin", playerName: "Rice", position: "CDM", fromGameweek: 5 });
    expect(`${letter.subject} ${letter.body}`).not.toMatch(/CDM/);
    expect(letter.subject).toBe("Rice has lost DM");
  });
});
