import { expect, test } from "vitest";
import { FIRST_INSTRUCTIONS } from "../../../convex/lineup/instructions";
import type { Cell } from "../../../convex/lineup/pitch";
import { thresholdSteps } from "../../../convex/matchup/thresholdSteps";
import { vidiprinter, type StoredStep, type VidiprinterPlayer, type VidiprinterTeam } from "../../../convex/matchup/vidiprinter";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { inTenths } from "../../../convex/scoring/values";

// Every point movement, up or down, gets a line, a clean sheet taken away included (spec/10, The
// commentary: Craig, 31 Oct 2026), so a centre-back's lines add up to his points. A clean sheet his
// minutes falling under 60 take away, by a substitution Sportmonks sends late or by the admin's
// hand (spec/07 S07.17), shows its −4 once, and the clean sheet put back its +4 once (#4829).

const SET = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], instructions: [...FIRST_INSTRUCTION_SCORING] } as ScoringSet;
const MATCH = 1;
const KICKOFF = Date.parse("2026-11-07T15:00:00Z");
const SALIBA = 103;
const CENTRE_BACK: Cell = { area: "defence", lane: "centre" };
const PARK_THE_BUS: VidiprinterTeam = { scoring: { instructions: ["parkTheBus"], backLine: null }, instructions: FIRST_INSTRUCTIONS };

type Stats = { minutes: number; clean_sheets: number };

/** The reads Saliba's record went through, oldest first, and the steps each stores over the last,
 *  as storeThresholdSteps keeps them: at the clock's minute, or untimed at the end of the match. */
function stepsOver(reads: readonly { stats: Stats; minute: number | null }[]): StoredStep[] {
  return reads.flatMap(({ stats, minute }, index) => {
    const before = index === 0 ? {} : reads[index - 1].stats;
    return thresholdSteps(before, stats, SET).map((step) => ({
      playerCode: SALIBA,
      ...step,
      minutes: stats.minutes,
      minutesBefore: before.minutes ?? 0,
      minute,
      ...(minute === null && { fullTime: true as const }),
    }));
  });
}

/** His lines over `reads`, newest first, his whole record the last read's. */
function linesOver(reads: readonly { stats: Stats; minute: number | null }[], team?: VidiprinterTeam) {
  const record = reads.at(-1)!.stats;
  const players = new Map<number, VidiprinterPlayer>([
    [SALIBA, { name: "Saliba", cell: CENTRE_BACK, role: undefined, line: undefined, inLineup: true, team, inMatch: new Map([[MATCH, { stats: record, played: true, points: 0 }]]) }],
  ]);
  const lines = vidiprinter([{ fixtureCode: MATCH, kickoff: KICKOFF, lines: [], steps: stepsOver(reads) }], players, SET);
  const moved = inTenths(lines.flatMap(({ priced }) => priced.moves).reduce((total, { points }) => total + points, 0));
  // His first minutes band is his kick-off line's (spec/10), so it is added to what his lines move.
  const firstBand = scoreMatch({ minutes: 1 }, SET, CENTRE_BACK).total!;
  return { shown: lines.map(({ text, points }) => `${text} | ${points}`), linesMake: inTenths(moved + firstBand), points: scoreMatch(record, SET, CENTRE_BACK, undefined, team?.scoring).total! };
}

/** On 62 minutes with nothing let in: a clean sheet, 6 points. */
const ON_62 = [
  { stats: { minutes: 30, clean_sheets: 0 }, minute: 30 },
  { stats: { minutes: 62, clean_sheets: 1 }, minute: 62 },
];

test("a centre-back on 62 with a clean sheet, then a read with him off on 58, shows a −1 and a −4 line, and his lines make his 1 point", () => {
  const { shown, linesMake, points } = linesOver([...ON_62, { stats: { minutes: 58, clean_sheets: 0 }, minute: 63 }]);
  expect(shown).toEqual(["~63' Saliba: 58 minutes | −1", "~63' Saliba: 0 clean sheets | −4", "~62' Saliba: 62 minutes | +1", "~62' Saliba: 1 clean sheet | +4"]);
  expect([points, linesMake]).toEqual([1, 1]);
});

test("S07.17 his minutes set to 45 by hand take his clean sheet's 4 off on a line, and clearing them puts it back once, so his lines make 6", () => {
  const setTo45 = [...ON_62, { stats: { minutes: 45, clean_sheets: 1 }, minute: 64 }];
  const set = linesOver(setTo45);
  expect(set.shown.slice(0, 2)).toEqual(["~64' Saliba: 45 minutes | −1", "~64' Saliba: 1 clean sheet | −4"]);
  expect([set.points, set.linesMake]).toEqual([1, 1]);

  const cleared = linesOver([...setTo45, { stats: { minutes: 62, clean_sheets: 1 }, minute: 65 }]);
  expect(cleared.shown.filter((line) => line.includes("clean sheet"))).toEqual(["~65' Saliba: 1 clean sheet | +4", "~64' Saliba: 1 clean sheet | −4", "~62' Saliba: 1 clean sheet | +4"]);
  expect([cleared.points, cleared.linesMake]).toEqual([6, 6]);
});

test("S10.24 his minutes put back under 60 after full time show the −1 and the −4 at the end of the match, either way round", () => {
  const atFullTime = [...ON_62, { stats: { minutes: 90, clean_sheets: 1 }, minute: 90 }];
  for (const after of [
    { minutes: 58, clean_sheets: 0 },
    { minutes: 45, clean_sheets: 1 },
  ]) {
    const { shown, linesMake, points } = linesOver([...atFullTime, { stats: after, minute: null }]);
    expect(shown.slice(0, 2)).toEqual([`Saliba: ${after.minutes} minutes | −1`, `Saliba: ${after.clean_sheets} clean sheet${after.clean_sheets === 1 ? "" : "s"} | −4`]);
    expect([points, linesMake]).toEqual([1, 1]);
  }
});

test("S10.3 a Park the bus side's clean sheet extra comes off once when his minutes fall under 60, and his lines make his points", () => {
  for (const after of [
    { minutes: 58, clean_sheets: 0 },
    { minutes: 45, clean_sheets: 1 },
  ]) {
    const { shown, linesMake, points } = linesOver([...ON_62, { stats: after, minute: 63 }], PARK_THE_BUS);
    expect(shown.filter((line) => line.includes("Park the bus"))).toEqual(["~63' Saliba: Park the bus | −1", "~62' Saliba: Park the bus | +1"]);
    expect(linesMake).toBe(points);
  }
});
