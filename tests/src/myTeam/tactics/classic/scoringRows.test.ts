import { describe, expect, it } from "vitest";
import { classicScoringRows } from "../../../../../src/myTeam/tactics/classic/scoringRows";
import type { Line } from "../../../../../convex/shared/lineNames";

// What his panel lists for each position, against spec/22's table and the approved pictures.

const listed = (line: Line) => classicScoringRows(line).map(({ label, points }) => `${label}: ${points}`);
const EVERY_LINE = ["Yellow card: −1", "Red card: −3", "Own goal: −2", "Penalty missed: −2"];

describe("a classic position's scoring", () => {
  it.each<[Line, string[]]>([
    ["FWD", ["Goal: 4", "Assist: 3"]],
    ["AM", ["Goal: 5", "Assist: 3", "Defensive actions, per 5: +1"]],
    ["CM", ["Goal: 5", "Assist: 3", "Clean sheet, 60 min: 2", "Defensive actions, per 4: +1"]],
    ["DEF", ["Goal: 5", "Assist: 3", "Clean sheet, 60 min: 4", "Goals conceded, per 2: −1", "Defensive actions, per 4: +1"]],
  ])("S22.13, S22.15, S22.18: %s", (line, own) => {
    expect(listed(line)).toEqual(["Appearance: 1, 2 at 60 min", ...own, ...EVERY_LINE]);
  });

  it("S22.15: a goalkeeper's saves, and the penalty saved for him alone", () => {
    expect(listed("GK")).toEqual(["Appearance: 1, 2 at 60 min", "Goal: 5", "Assist: 3", "Clean sheet, 60 min: 4", "Goals conceded, per 2: −1", "Saves, per 2: +1", ...EVERY_LINE, "Penalty saved: 5"]);
  });
});
