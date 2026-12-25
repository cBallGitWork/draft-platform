import { expect, test } from "vitest";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { ATTACK, BELLOUMI, DEWSBURY_HALL, recordedLineOf, GELHARDT, MIDFIELD, PHILLIPS, team, TZOLAKIS } from "../../support/convex/teamPoints.harness";

// A classic league's team (spec/22, Scoring): each man priced by his line's row in classic's own
// set, whatever slot he fills, with no role or team scoring.

const LINES = new Map([
  [TZOLAKIS, "GK"],
  [DEWSBURY_HALL, "DEF"],
  [GELHARDT, "FWD"],
  [BELLOUMI, "AM"],
  [PHILLIPS, "GK"],
] as const);

const classic = (changes: Parameters<typeof team>[0] = {}) => team({ set: CLASSIC_SCORING, lines: LINES, ...changes });

test("S22.19 a man standing in midfield is priced by his line's row, DEF, and his slot says so", () => {
  const midfielder = classic().starters.find((slot) => slot.playerCode === DEWSBURY_HALL)!;
  expect(midfielder.cell).toEqual(MIDFIELD);
  expect(midfielder.line).toBe("DEF");
  expect(midfielder.matches).toEqual([scoreMatch(recordedLineOf(DEWSBURY_HALL), CLASSIC_SCORING, "DEF")]);
  expect(midfielder.points).not.toBe(scoreMatch(recordedLineOf(DEWSBURY_HALL), CLASSIC_SCORING, MIDFIELD).total);
});

test("S22.19 a sub who comes on is priced by his own line, AM, not the cell he comes on in", () => {
  const scored = classic({ substitutions: [{ off: GELHARDT, on: BELLOUMI, cell: ATTACK }] });
  const sub = scored.bench.find((slot) => slot.playerCode === BELLOUMI)!;
  expect(sub).toMatchObject({ counts: true, cell: ATTACK, line: "AM" });
  expect(sub.matches).toEqual([scoreMatch(recordedLineOf(BELLOUMI), CLASSIC_SCORING, "AM")]);
});

test("S22.8 no role, instruction or back line scores in a classic league, even when the lineup names them", () => {
  const scored = classic({
    lineup: { starters: [{ playerCode: GELHARDT, ...ATTACK, role: "poacher" }], bench: [] },
    team: { instructions: ["shootOnSight"], backLine: null },
  });
  const [striker] = scored.starters;
  expect(striker.matches.every((match) => match.role === undefined && match.instructions === undefined)).toBe(true);
  expect(striker.matches).toEqual([scoreMatch(recordedLineOf(GELHARDT), CLASSIC_SCORING, "FWD")]);
});

test("S22.23 a bench man the deadline kept no line for is greyed at his bench cell, never counted", () => {
  const scored = classic({ lines: new Map([...LINES, [PHILLIPS, null]]) });
  const keeper = scored.bench.find((slot) => slot.playerCode === PHILLIPS)!;
  expect(keeper.counts).toBe(false);
  expect(keeper.line).toBeUndefined();
});

test("S05.71 a starter who lost his line and played, with no one to cover him, scores nothing and nothing throws", () => {
  const scored = classic({ lines: new Map([...LINES, [GELHARDT, null]]), positionless: [GELHARDT] });
  expect(scored.starters.find((slot) => slot.playerCode === GELHARDT)!.counts).toBe(false);
  const withHim = classic();
  const hisPoints = withHim.starters.find((slot) => slot.playerCode === GELHARDT)!.points!;
  expect(hisPoints).not.toBe(0);
  expect(scored.total).toBeCloseTo(withHim.total - hisPoints);
});

test("S22.23 a starter who counts with no line kept throws, never a guessed line", () => {
  expect(() => classic({ lines: new Map([...LINES, [GELHARDT, null]]) })).toThrow(/held no line at the deadline/);
});
