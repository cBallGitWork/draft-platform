import { expect, test } from "vitest";
import { FIRST_INSTRUCTIONS } from "../../../convex/lineup/instructions";
import type { Cell } from "../../../convex/lineup/pitch";
import { statWords } from "../../../convex/matchup/handSetLines";
import { thresholdSteps } from "../../../convex/matchup/thresholdSteps";
import { vidiprinter, type StoredStep, type VidiprinterPlayer, type VidiprinterTeam } from "../../../convex/matchup/vidiprinter";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { CLEAN_SHEETS } from "../../../convex/scoring/statKeys";
import { inTenths } from "../../../convex/scoring/values";
import { KICKOFF } from "../../support/convex/matchStats.harness";

// Every point movement, up or down, gets a line, a clean sheet taken away included (spec/10, The
// commentary: Craig, 31 Oct 2026), so a centre-back's lines add up to his points. A clean sheet his
// minutes falling under 60 take away, by a substitution Sportmonks sends late or by the admin's
// hand (spec/07 S07.17), shows its −4 once, and the clean sheet put back its +4 once (#4829).

const SET = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], instructions: [...FIRST_INSTRUCTION_SCORING] } as ScoringSet;
const HIS_MATCH = 1;
const SALIBAS_CODE = 103;
const CENTRE_BACKS_CELL: Cell = { area: "defence", lane: "centre" };
const PARK_THE_BUS: VidiprinterTeam = { scoring: { instructions: ["parkTheBus"], backLine: null }, instructions: FIRST_INSTRUCTIONS };

type Stats = { minutes: number; clean_sheets: number };
type Read = { stats: Stats; minute: number | null };

/** The steps each of Saliba's reads, oldest first, stores over the last, as storeThresholdSteps
 *  keeps them: at the clock's minute, or untimed at the end of the match. */
function stepsOver(reads: readonly Read[]): StoredStep[] {
  return reads.flatMap(({ stats, minute }, index) => {
    const before: Partial<Stats> = index === 0 ? {} : reads[index - 1].stats;
    return thresholdSteps(before, stats, SET).map((step) => ({
      playerCode: SALIBAS_CODE,
      ...step,
      minutes: stats.minutes,
      minutesBefore: before.minutes ?? 0,
      minute,
      ...(minute === null && { fullTime: true as const }),
    }));
  });
}

/** His lines over `reads`, newest first, what they make with his first minutes band (his kick-off
 *  line's, spec/10), and his points, his whole record the last read's. */
function linesOver(reads: readonly Read[], team?: VidiprinterTeam) {
  const record = reads.at(-1)!.stats;
  const players = new Map<number, VidiprinterPlayer>([
    [SALIBAS_CODE, { name: "Saliba", cell: CENTRE_BACKS_CELL, role: undefined, line: undefined, inLineup: true, team, inMatch: new Map([[HIS_MATCH, { stats: record, played: true, points: 0 }]]) }],
  ]);
  const lines = vidiprinter([{ fixtureCode: HIS_MATCH, kickoff: KICKOFF, lines: [], steps: stepsOver(reads) }], players, SET);
  const moved = lines.flatMap(({ priced }) => priced.moves).reduce((total, { points }) => total + points, 0);
  const firstBand = scoreMatch({ minutes: 1 }, SET, CENTRE_BACKS_CELL).total!;
  return {
    shown: lines.map(({ text, points }) => `${text} | ${points}`),
    linesMake: inTenths(moved + firstBand),
    points: scoreMatch(record, SET, CENTRE_BACKS_CELL, undefined, team?.scoring).total!,
  };
}

/** His clean sheet's line, for `count` of them. */
const cleanSheetLine = (when: string, count: number, points: string) => `${when}Saliba: ${statWords(CLEAN_SHEETS, count, SET)} | ${points}`;

/** On 62 minutes with nothing let in: a clean sheet, 6 points. */
const ON_62: Read[] = [
  { stats: { minutes: 30, clean_sheets: 0 }, minute: 30 },
  { stats: { minutes: 62, clean_sheets: 1 }, minute: 62 },
];

test("a centre-back on 62 with a clean sheet, then a read with him off on 58, shows a −1 and a −4 line, and his lines make his 1 point", () => {
  const { shown, linesMake, points } = linesOver([...ON_62, { stats: { minutes: 58, clean_sheets: 0 }, minute: 63 }]);
  expect(shown).toEqual(["~63' Saliba: 58 minutes | −1", cleanSheetLine("~63' ", 0, "−4"), "~62' Saliba: 62 minutes | +1", cleanSheetLine("~62' ", 1, "+4")]);
  expect([points, linesMake]).toEqual([1, 1]);
});

test("S07.17 his minutes set to 45 by hand take his clean sheet's 4 off on a line, and clearing them puts it back once, so his lines make 6", () => {
  const setTo45 = [...ON_62, { stats: { minutes: 45, clean_sheets: 1 }, minute: 64 }];
  const set = linesOver(setTo45);
  expect(set.shown.slice(0, 2)).toEqual(["~64' Saliba: 45 minutes | −1", cleanSheetLine("~64' ", 1, "−4")]);
  expect([set.points, set.linesMake]).toEqual([1, 1]);

  const cleared = linesOver([...setTo45, { stats: { minutes: 62, clean_sheets: 1 }, minute: 65 }]);
  const cleanSheets = [cleanSheetLine("~65' ", 1, "+4"), cleanSheetLine("~64' ", 1, "−4"), cleanSheetLine("~62' ", 1, "+4")];
  expect(cleared.shown.filter((line) => cleanSheets.includes(line))).toEqual(cleanSheets);
  expect([cleared.points, cleared.linesMake]).toEqual([6, 6]);
});

test("S10.24 his minutes put back under 60 after full time show the −1 and the −4 at the end of the match, either way round", () => {
  const atFullTime = [...ON_62, { stats: { minutes: 90, clean_sheets: 1 }, minute: 90 }];
  for (const after of [
    { minutes: 58, clean_sheets: 0 },
    { minutes: 45, clean_sheets: 1 },
  ]) {
    const { shown, linesMake, points } = linesOver([...atFullTime, { stats: after, minute: null }]);
    expect(shown.slice(0, 2)).toEqual([`Saliba: ${after.minutes} minutes | −1`, cleanSheetLine("", after.clean_sheets, "−4")]);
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

test("S10.36: a clean sheet taken away is said to be gone, never counted as none", () => {
  expect(statWords(CLEAN_SHEETS, 0, SET)).toBe("clean sheet gone"); // one-home-ok: pins the exact words a manager reads
  expect(statWords(CLEAN_SHEETS, 1, SET)).toBe("1 clean sheet");
});
