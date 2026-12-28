// A team instruction's move gets a live line like a role's, worded with its name (S10.3).
import { expect, test } from "vitest";
import { FIRST_INSTRUCTIONS } from "../../../convex/lineup/instructions";
import type { Cell } from "../../../convex/lineup/pitch";
import { vidiprinter, type StoredStep, type VidiprinterPlayer, type VidiprinterTeam } from "../../../convex/matchup/vidiprinter";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS, FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { roleTotal, scoreMatch } from "../../../convex/scoring/scoring";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { ACCURATE_PASSES, INTERCEPTIONS, MISPLACED_PASSES, PASSES, TACKLES_WON } from "../../../convex/scoring/statKeys";
import { inTenths } from "../../../convex/scoring/values";
import { thresholdSteps } from "../../../convex/matchup/thresholdSteps";

// The team instructions' live lines (#990; Craig, 9 Nov 2026: "instruction moves get live lines
// like a role's, worded with the instruction's name"): "~71' Rice: Get stuck in", +1, its own line
// beside the one that moved it.

const SET = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], instructions: [...FIRST_INSTRUCTION_SCORING] } as ScoringSet;
const MATCH = 1;
const KICKOFF = Date.parse("2026-11-07T15:00:00Z");
const RICE = 101;
const MIDFIELD: Cell = { area: "midfield", lane: "centre" };

const team = (...instructions: string[]): VidiprinterTeam => ({ scoring: { instructions, backLine: null }, instructions: FIRST_INSTRUCTIONS });

/** Rice in midfield, his record whole, ninety minutes played, under `picked`. */
const rice = (stats: Record<string, number>, picked: VidiprinterTeam | undefined): Map<number, VidiprinterPlayer> =>
  new Map([[RICE, { name: "Rice", cell: MIDFIELD, role: undefined, line: undefined, inLineup: true, team: picked, inMatch: new Map([[MATCH, { stats: { minutes: 90, ...stats }, played: true, points: 0 }]]) }]]);

const step = (stat: string, from: number, to: number, minute: number): StoredStep => ({ playerCode: RICE, stat, from, to, minutes: minute, minute });

const shown = (players: Map<number, VidiprinterPlayer>, { steps = [], lines = [] }: { steps?: StoredStep[]; lines?: Parameters<typeof vidiprinter>[0][number]["lines"] }) =>
  vidiprinter([{ fixtureCode: MATCH, kickoff: KICKOFF, lines, steps }], players, SET).map(({ text, points }) => (points === null ? text : `${text} | ${points}`));

test("a step that moves an instruction shows its own line, worded with its name: Rice's fifth tackle under Get stuck in", () => {
  const players = rice({ won_tackle: 5 }, team("getItWide", "getStuckIn"));
  expect(shown(players, { steps: [step("won_tackle", 4, 5, 71)] })).toEqual(["~71' Rice: Get stuck in | +1"]);
  // A step that moves no whole `every` shows nothing.
  expect(shown(players, { steps: [step("won_tackle", 3, 4, 65)] })).toEqual([]);
});

test("its move counts in his team's column, as the line's own move for him", () => {
  const [line] = vidiprinter([{ fixtureCode: MATCH, kickoff: KICKOFF, lines: [], steps: [step("won_tackle", 4, 5, 71)] }], rice({ won_tackle: 5 }, team("getStuckIn")), SET);
  expect(line.priced).toEqual({ fixtureCode: MATCH, about: [RICE], moves: [{ playerCode: RICE, points: 1 }] });
});

test("no line for an instruction his team didn't pick, nor for a man in no lineup", () => {
  expect(shown(rice({ won_tackle: 5 }, team("getItWide", "clearIt")), { steps: [step("won_tackle", 4, 5, 71)] })).toEqual([]);
  expect(shown(rice({ won_tackle: 5 }, undefined), { steps: [step("won_tackle", 4, 5, 71)] })).toEqual([]);
});

test("a card's line shows its instruction's move on a line of its own, above it", () => {
  const card = { sourceId: 7, text: "54' YELLOW Rice", minute: 54, addedMinute: 0, type: "yellow card", playerCodes: [RICE] }; // one-home-ok: the feed's event type, not words on screen
  expect(shown(rice({ yellow_cards: 1 }, team("getItWide", "getStuckIn")), { lines: [card] })).toEqual([
    "54' Rice: Get stuck in | −2",
    "54' YELLOW Rice | −1",
  ]);
});

test("Keep it tight early's move shows at the read that brings the half-time score", () => {
  const players = rice({ clean_sheet_half_time: 1, goals_conceded_half_time: 0 }, team("playOutFromTheBack", "keepItTightEarly"));
  expect(shown(players, { steps: [step("clean_sheet_half_time", 0, 1, 45)] })).toEqual(["~45' Rice: Keep it tight early | +1"]);
});

test("a step that moves both his points by the rules and an instruction shows both lines", () => {
  // Park the bus: a clean sheet past 60 minutes is +1 more for a defender, on top of base scoring's.
  const players = new Map([[RICE, { ...rice({ clean_sheets: 1 }, team("getItWide", "parkTheBus")).get(RICE)!, cell: { area: "defence", lane: "leftCentre" } as Cell }]]);
  expect(shown(players, { steps: [step("clean_sheets", 1, 1, 60)] })).toEqual(["~60' Rice: Park the bus | +1", "~60' Rice: 1 clean sheet | +4"]);
});

// Every point movement gets a line (spec/10, The commentary, S10.3): each step is priced on his
// record as it stood when it landed, so one instruction or role point is one line, and the lines
// add up to his points but the first minutes band, which his kick-off line says (spec/10).

const STEP_MAN = 102;
const ROLES_SET = { ...SET, roles: FIRST_SCORING_WITH_ROLES.roles } as ScoringSet;

/** One man priced at `cell` in `role` under `picked`, his whole record `stats`. */
const stepMan =(name: string, cell: Cell, role: string | undefined, stats: Record<string, number>, picked: VidiprinterTeam | undefined): Map<number, VidiprinterPlayer> =>
  new Map([[STEP_MAN, { name, cell, role, line: undefined, inLineup: true, team: picked, inMatch: new Map([[MATCH, { stats, played: true, points: 0 }]]) }]]);

/** The steps a live read stores for him going from `before` to `after`, at the clock's `minute`. */
const readSteps = (before: Record<string, number>, after: Record<string, number>, minute: number): StoredStep[] =>
  thresholdSteps(before, after, SET).map((each) => ({ playerCode: STEP_MAN, ...each, minutes: after.minutes, minute }));

const linesOf = (players: Map<number, VidiprinterPlayer>, steps: StoredStep[], set: ScoringSet = SET) => vidiprinter([{ fixtureCode: MATCH, kickoff: KICKOFF, lines: [], steps }], players, set);

const withPoints = (lines: ReturnType<typeof linesOf>) => lines.map(({ text, points }) => `${text} | ${points}`);

const movedBy = (lines: ReturnType<typeof linesOf>) => inTenths(lines.flatMap(({ priced }) => priced.moves).reduce((total, { points }) => total + points, 0));

test("S10.3 a Park the bus centre-back's read past 60', minutes 59 to 60 and a clean sheet 0 to 1, shows one Park the bus line, and his lines add up to his points", () => {
  const centreBack: Cell = { area: "defence", lane: "centre" };
  const picked = team("getItWide", "parkTheBus");
  const record = { minutes: 60, clean_sheets: 1 };
  const steps = readSteps({ minutes: 59, clean_sheets: 0 }, record, 60);
  expect(steps.map(({ stat }) => stat).toSorted()).toEqual(["clean_sheets", "minutes"]);
  // Stored either way round, the read is priced the same.
  for (const stored of [steps, steps.toReversed()]) {
    const lines = linesOf(stepMan("Saliba", centreBack, undefined, record, picked), stored);
    expect(withPoints(lines).filter((line) => line.includes("Park the bus"))).toEqual(["~60' Saliba: Park the bus | +1"]);
    const points = scoreMatch(record, SET, centreBack, undefined, picked.scoring).total!;
    const firstBand = scoreMatch({ minutes: 1 }, SET, centreBack).total!;
    expect(movedBy(lines)).toBe(inTenths(points - firstBand));
  }
});

test("S10.3 under Press high one tackle then one interception shows a single +1, at the interception", () => {
  const upFront: Cell = { area: "attack", lane: "centre" };
  const players = stepMan("Saka", upFront, undefined, { minutes: 90, [TACKLES_WON]: 1, [INTERCEPTIONS]: 1 }, team("getItWide", "pressHigh"));
  const steps = [...readSteps({ minutes: 20 }, { minutes: 20, [TACKLES_WON]: 1 }, 20), ...readSteps({ minutes: 60, [TACKLES_WON]: 1 }, { minutes: 60, [TACKLES_WON]: 1, [INTERCEPTIONS]: 1 }, 60)];
  expect(withPoints(linesOf(players, steps))).toEqual(["~60' Saka: Press high | +1"]);
});

test("S10.3 a Tracking winger's 3 tackles then 3 interceptions show a line for each of his three role points", () => {
  const winger: Cell = { area: "attackingMidfield", lane: "right" };
  const players = stepMan("Saka", winger, "trackingWinger", { minutes: 90, [TACKLES_WON]: 3, [INTERCEPTIONS]: 3 }, undefined);
  const steps: StoredStep[] = [TACKLES_WON, INTERCEPTIONS].flatMap((stat, half) =>
    [0, 1, 2].map((from) => ({ playerCode: STEP_MAN, stat, from, to: from + 1, minutes: 10 + half * 40 + from * 10, minute: 10 + half * 40 + from * 10 })),
  );
  const lines = linesOf(players, steps, ROLES_SET);
  expect(lines.map(({ points }) => points)).toEqual(["+1", "+1", "+1"]);
  expect(movedBy(lines)).toBe(roleTotal({ [TACKLES_WON]: 3, [INTERCEPTIONS]: 3 }, ROLES_SET, "trackingWinger"));
});

test("S10.3 a Metronome's misplaced passes, a stat of the site's own, move his role's points on their step", () => {
  const holding: Cell = { area: "defensiveMidfield", lane: "centre" };
  // 50 passes, 40 of them accurate: 10 misplaced in his whole record, his eighth among them.
  const players = stepMan("Rice", holding, "metronome", { minutes: 90, [PASSES]: 50, [ACCURATE_PASSES]: 40 }, undefined);
  const lines = linesOf(players, [{ playerCode: STEP_MAN, stat: MISPLACED_PASSES, from: 7, to: 8, minutes: 70, minute: 70 }], ROLES_SET);
  expect(withPoints(lines)).toEqual(["~70' Rice: 8 misplaced passes | −1"]);
});
