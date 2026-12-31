// A player's line in a classic league (spec/22, Lines; #2623): one of five over his positions,
// starting as the line he has most starts in, moved by a run of starts in another line, and the
// admin's line winning over all of it.

import { describe, expect, test } from "vitest";
import { keptWithStart, lineFrom as lineFromRow, lineOf, lineOfPosition, type LineInputs } from "../../../convex/positions/lines";
import { LINE_NAMES } from "../../../convex/shared/lineNames";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import { labelPositions, POSITIONS } from "../../../convex/positions/positionTables";
import type { Start } from "../../../convex/positions/positions";
import { CENTRE_BACK, HOLDING, LEFT_WINGER, played, RIGHT_BACK, times } from "../../support/convex/positionStarts.harness";
import { DAY_MS } from "../../../convex/shared/time";

const inputs = (starts: Start[], more: Partial<LineInputs> = {}): LineInputs => ({
  starts,
  adminLine: null,
  labelPositions: [],
  thresholds: FIRST_THRESHOLDS,
  judgedBefore: null,
  ...more,
});
const lineFrom = (starts: Start[], more?: Partial<LineInputs>) => lineOf(inputs(starts, more));

describe("S22.3 the lines", () => {
  test("S22.3 are GK, DEF (CB, FB, WB), CM (CDM, CM, WM), AM (CAM, W) and FWD (ST, SS)", () => {
    expect(LINE_NAMES).toEqual(["GK", "DEF", "CM", "AM", "FWD"]);
    expect(Object.fromEntries(POSITIONS.map((position) => [position, lineOfPosition(position)]))).toEqual({
      GK: "GK",
      CB: "DEF",
      FB: "DEF",
      WB: "DEF",
      CDM: "CM",
      CM: "CM",
      WM: "CM",
      CAM: "AM",
      W: "AM",
      SS: "FWD",
      ST: "FWD",
    });
  });
});

describe("S22.4 S22.5 his one line", () => {
  test("S22.4 S22.5 is the one line he has most starts in, whatever positions he plays in it", () => {
    expect(lineFrom(played(CENTRE_BACK, HOLDING, RIGHT_BACK, CENTRE_BACK, HOLDING))).toEqual({
      line: "DEF",
      source: "starts",
      movedFrom: null,
      flagged: null,
    });
  });

  test("S22.5 counts only his newest 38 starts", () => {
    // 3 at DEF, then 38 at CM: his newest 38 are all CM, so no run moved him there.
    const starts = played(...times(CENTRE_BACK, 3), ...times(HOLDING, 38));
    expect(lineFrom(starts)).toEqual({ line: "CM", source: "starts", movedFrom: null, flagged: null });
  });

  test("S22.5 S22.28 a tie in his first three starts goes to the line he started in last", () => {
    expect(lineFrom(played(HOLDING, CENTRE_BACK, LEFT_WINGER)).line).toBe("AM");
  });

  test("S22.5 is none while no start places him", () => {
    expect(lineFrom([]).line).toBeNull();
  });
});

describe("S22.28 his first three starts settle his line", () => {
  test("S22.28 four in midfield then four in defence, he stays in midfield", () => {
    expect(lineFrom(played(...times(HOLDING, 4), ...times(CENTRE_BACK, 4)))).toMatchObject({ line: "CM", movedFrom: null });
  });

  test("S22.28 split evenly between two lines, he stays where his first three put him", () => {
    expect(lineFrom(played(...Array.from({ length: 10 }, () => [CENTRE_BACK, HOLDING]).flat())).line).toBe("DEF");
    expect(lineFrom(played(HOLDING, HOLDING, CENTRE_BACK, ...times(CENTRE_BACK, 4), HOLDING, ...times(CENTRE_BACK, 5))).line).toBe("CM");
  });

  test("S22.28 five in a row in another line don't move him; six do", () => {
    const after = (count: number) => lineFrom(played(...times(HOLDING, 3), ...times(CENTRE_BACK, count)));
    expect(after(5)).toMatchObject({ line: "CM", movedFrom: null });
    expect(after(6)).toMatchObject({ line: "DEF", movedFrom: "CM" });
  });

  test("S22.28 the admin's line moves him whatever his starts", () => {
    expect(lineFrom(played(...times(HOLDING, 3)), { adminLine: "DEF" })).toMatchObject({ line: "DEF", source: "admin" });
  });

  test("S22.28 S22.24 until he has three starts, his label gives his line", () => {
    const label = { labelPositions: labelPositions("Attacker") ?? [] };
    expect(lineFrom(played(CENTRE_BACK, CENTRE_BACK), label)).toMatchObject({ line: "FWD", source: "label" });
    expect(lineFrom(played(...times(CENTRE_BACK, 3)), label)).toMatchObject({ line: "DEF", source: "starts" });
  });
});

describe("S22.28 his line once his first three starts have left the 38 his row holds", () => {
  const how = { thresholds: FIRST_THRESHOLDS, judgedBefore: null };
  /** His row after filing `starts` one by one, oldest first, as the positions read does, and his line after each. */
  const filed = (starts: Start[]) => {
    let row: Parameters<typeof keptWithStart>[0] = { starts: [] };
    const lines = starts.map((start) => {
      row = keptWithStart(row, start, how.thresholds);
      return lineFromRow(row, how).line;
    });
    return { row, lines };
  };

  test("S22.28 a regular swapping between defence and midfield every match stays where his first three put him, however many he starts", () => {
    const { row, lines } = filed(played(...Array.from({ length: 40 }, () => [CENTRE_BACK, HOLDING]).flat()));
    expect(row.starts).toHaveLength(38);
    expect(lines.slice(2)).toEqual(Array(78).fill("DEF"));
  });

  test("S22.28 six in a row in another line still move him after the starts that settled him have gone", () => {
    const { lines } = filed(played(...times(CENTRE_BACK, 3), ...times(HOLDING, 38)));
    expect(lines.slice(2, 8)).toEqual(Array(6).fill("DEF"));
    expect(lines.slice(8)).toEqual(Array(33).fill("CM"));
  });
});

describe("S22.6 a run of starts in another line", () => {
  test("S22.6 of 3 flags him to move, warning his manager, and 6 moves him there", () => {
    const run = (count: number) => lineFrom(played(...times(HOLDING, 16), ...times(CENTRE_BACK, count)));
    expect(run(2)).toMatchObject({ line: "CM", flagged: null });
    expect(run(3)).toMatchObject({ line: "CM", flagged: { line: "DEF", startsThere: 3 } });
    expect(run(5)).toMatchObject({ line: "CM", flagged: { line: "DEF", startsThere: 5 } });
    expect(run(6)).toMatchObject({ line: "DEF", movedFrom: "CM", flagged: null });
  });

  test("S22.6 recent starts win: 16 in one line then 15 in another, he plays the newer", () => {
    expect(lineFrom(played(...times(HOLDING, 16), ...times(CENTRE_BACK, 15))).line).toBe("DEF");
  });

  test("S22.6 is broken by a start back in his line, and runs across two other lines don't add up", () => {
    expect(lineFrom(played(...times(HOLDING, 10), CENTRE_BACK, CENTRE_BACK, HOLDING, CENTRE_BACK)).flagged).toBeNull();
    expect(lineFrom(played(...times(HOLDING, 10), CENTRE_BACK, CENTRE_BACK, LEFT_WINGER, LEFT_WINGER)).flagged).toBeNull();
    expect(lineFrom(played(...times(HOLDING, 10), ...times(CENTRE_BACK, 6), HOLDING, HOLDING))).toMatchObject({ line: "DEF", movedFrom: "CM" });
  });

  test("S22.6 a start that places him nowhere neither adds to the run nor ends it", () => {
    const nowhere = { formation: null, line: null, place: null };
    const starts = played(...times(HOLDING, 10), CENTRE_BACK, CENTRE_BACK, nowhere, CENTRE_BACK);
    expect(lineFrom(starts).flagged).toEqual({ line: "DEF", startsThere: 3 });
  });

  test("S22.6 moves him only between gameweeks: starts from the league's own deadline wait for the next", () => {
    const starts = played(...times(HOLDING, 10), ...times(CENTRE_BACK, 6));
    const sixthDefStart = starts.at(-1)!.kickoff;
    expect(lineFrom(starts, { judgedBefore: sixthDefStart })).toMatchObject({ line: "CM", flagged: { line: "DEF", startsThere: 5 } });
    expect(lineFrom(starts, { judgedBefore: sixthDefStart + DAY_MS }).line).toBe("DEF");
  });

  test("S22.6 follows the admin's thresholds", () => {
    const starts = played(...times(HOLDING, 10), ...times(CENTRE_BACK, 2));
    expect(lineFrom(starts, { thresholds: { flagAfter: 1, removeAfter: 2 } })).toMatchObject({ line: "DEF", movedFrom: "CM" });
  });
});

describe("S22.7 the admin's line", () => {
  test("S22.7 wins over his starts, flagging nothing", () => {
    expect(lineFrom(played(...times(HOLDING, 10), ...times(CENTRE_BACK, 4)), { adminLine: "FWD" })).toEqual({
      line: "FWD",
      source: "admin",
      movedFrom: null,
      flagged: null,
    });
    expect(lineFrom([], { adminLine: "GK" }).line).toBe("GK");
  });

  test("S22.7 S22.24 wins over his label, confirming his line", () => {
    expect(lineFrom([], { adminLine: "AM", labelPositions: ["ST"] })).toMatchObject({ line: "AM", source: "admin" });
  });
});

describe("S22.24 a new signing no start places", () => {
  const fromLabel = (label: string, starts: Start[] = []) => lineFrom(starts, { labelPositions: labelPositions(label) ?? [] });

  test("S22.24 his label gives his line at once, unconfirmed", () => {
    expect(fromLabel("Centre Forward")).toEqual({ line: "FWD", source: "label", movedFrom: null, flagged: null });
    expect(fromLabel("Attacking Midfield").line).toBe("AM");
    expect(fromLabel("Defender").line).toBe("DEF");
  });

  test("S22.24 the detailed position first: an attacking midfielder or a winger is AM, a central or defensive midfielder CM", () => {
    expect(["Attacking Midfield", "Left Wing", "Right Wing", "Central Midfield", "Defensive Midfield"].map((label) => fromLabel(label).line)).toEqual([
      "AM",
      "AM",
      "AM",
      "CM",
      "CM",
    ]);
  });

  test("S22.24 a label covering two lines gives the one most of its positions sit in: Midfielder CM, Attacker FWD", () => {
    expect(fromLabel("Midfielder").line).toBe("CM");
    expect(fromLabel("Attacker").line).toBe("FWD");
  });

  test("S22.24 S22.28 his starts take over once he has three", () => {
    expect(fromLabel("Attacker", played(CENTRE_BACK, CENTRE_BACK, CENTRE_BACK))).toMatchObject({ line: "DEF", source: "starts" });
  });

  test("S22.24 reads the label his positions row holds, as his positions do", () => {
    const how = { thresholds: FIRST_THRESHOLDS, judgedBefore: null };
    expect(lineFromRow({ starts: [], plLabel: "Midfielder" }, how)).toMatchObject({ line: "CM", source: "label" });
    expect(lineFromRow({ starts: [], plLabel: "Midfielder", line: "AM" }, how)).toMatchObject({ line: "AM", source: "admin" });
  });

  test("S22.21 S22.24 has none with no label, or one no table knows", () => {
    expect(lineFrom([]).line).toBeNull();
    expect(fromLabel("Sweeper")).toMatchObject({ line: null, source: null });
  });
});
