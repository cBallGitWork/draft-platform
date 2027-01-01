import { expect, test } from "vitest";
import { autoSubs } from "../../../convex/lineup/autoSubs.ts";
import { FIRST_INSTRUCTIONS, keptOrSwitched, SIDES } from "../../../convex/lineup/instructions.ts";
import { ALL_CELLS, GOALKEEPER_AREA, LINE_CELL, mayStand } from "../../../convex/lineup/pitch.ts";
import { backLineOf, FIRST_PRESETS } from "../../../convex/lineup/presets.ts";
import { POSITIONS } from "../../../convex/positions/positionTables.ts";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring.ts";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring.ts";
import { scoreMatch } from "../../../convex/scoring/scoring.ts";
import { headToHeadTable as siteTable, TIE_BREAKS } from "../../../convex/table/standings.ts";
import { LEAGUE_AVERAGE, seededRandom } from "../../../convex/table/roundRobin.ts";
import { checkGameweek } from "../../../scripts/score-checker/check.mjs";
import { formationOf } from "../../../scripts/score-checker/formation.mjs";
import { canPlay, mayFillIn } from "../../../scripts/score-checker/pitch.mjs";
import { matchPoints } from "../../../scripts/score-checker/points.mjs";
import { AVERAGE, headToHeadTable } from "../../../scripts/score-checker/table.mjs";
import { afterAutoSubs } from "../../../scripts/score-checker/team.mjs";
import { CLASSIC_SET, FIRST_LINE_LIMITS, FIRST_SET } from "../../../scripts/score-checker/values.mjs";
import { bySite, randomLeague, rowsOf } from "../../support/scripts/scoreChecker.harness.mjs";

// The two scorers over the same made-up teams: the score checker's (scripts/score-checker/), written from
// spec/ alone, and the site's. They agree today, so a change that moves either on its own fails here.

const LEAGUES = 8;
const LINES = Object.keys(LINE_CELL);

test("S06.20 S06.26 both let the same men stand in the same slots, in position or out of it", () => {
  for (const position of POSITIONS) {
    for (const cell of ALL_CELLS) expect(canPlay([position], cell, true) || mayFillIn([position], cell), `${position} ${cell.area} ${cell.lane}`).toBe(mayStand([position], cell));
  }
});

test("S05.5 S05.29 S05.52 every team in random leagues gets the same total from both, auto-subs, roles, instructions and doubles in", () => {
  let subs = 0;
  for (let seed = 1; seed <= LEAGUES; seed++) {
    const teams = randomLeague(seed);
    const { league, week } = rowsOf(teams);
    const { wrong, unknown, faults } = checkGameweek(league, week);
    expect({ seed, wrong, unknown, faults }).toEqual({ seed, wrong: [], unknown: [], faults: [] });
    subs += teams.reduce((sum, each) => sum + bySite(each).subs, 0);
  }
  expect(subs).toBeGreaterThan(LEAGUES * 10);
});

test("S06.21 both score a gameweek kept before men could play out of position by the slot, as it was", () => {
  let moved = 0;
  for (let seed = 1; seed <= LEAGUES; seed++) {
    const teams = randomLeague(seed).map((each) => ({ ...each, outOfPosition: false }));
    const { league, week } = rowsOf(teams);
    expect({ seed, wrong: checkGameweek(league, week).wrong }).toEqual({ seed, wrong: [] });
    moved += teams.filter((each) => bySite(each).total !== bySite({ ...each, outOfPosition: true }).total).length;
  }
  expect(moved).toBeGreaterThan(0);
});

test("S05.41 a formation allows and starts on the same instructions, and prices its back line the same", () => {
  const random = seededRandom("formations");
  const edited = FIRST_PRESETS.map(({ cells }) => {
    const free = ALL_CELLS.filter((cell) => cell.area !== GOALKEEPER_AREA && !cells.some((each) => each.area === cell.area && each.lane === cell.lane));
    return cells.with(1 + Math.floor(random() * 10), free[Math.floor(random() * free.length)]);
  });
  const keysOf = (side) => [undefined, ...FIRST_INSTRUCTIONS.filter((each) => each.side === side).map(({ key }) => key)];
  for (const cells of [...FIRST_PRESETS.map((preset) => preset.cells), ...edited]) {
    for (const attacking of keysOf(SIDES[0])) {
      for (const defensive of keysOf(SIDES[1])) {
        const { pair } = keptOrSwitched({ attacking, defensive }, cells, FIRST_PRESETS, FIRST_INSTRUCTIONS);
        expect(formationOf(cells, { attacking, defensive }, FIRST_PRESETS)).toEqual({
          instructions: [pair.attacking, pair.defensive],
          backLine: backLineOf(cells, FIRST_PRESETS),
        });
      }
    }
  }
});

test("the first set and classic's price every match the same in every slot", () => {
  const records = randomLeague("matches", 4).flatMap(({ records: men }) => [...men.values()].flat()).filter(({ played }) => played);
  for (const record of records) {
    for (const slot of ALL_CELLS) expect(matchPoints(record, FIRST_SET, { slot })).toBe(scoreMatch(record.stats, FIRST_SCORING, slot).total);
    for (const line of LINES) expect(matchPoints(record, CLASSIC_SET, { slot: LINE_CELL[line] })).toBe(scoreMatch(record.stats, CLASSIC_SCORING, line).total);
  }
});

test("S22.9 a classic league brings on the same men", () => {
  const random = seededRandom("classic");
  const pick = (items) => items[Math.floor(random() * items.length)];
  for (let round = 0; round < 200; round++) {
    const lineOf = new Map();
    const signed = (line) => lineOf.set(lineOf.size + 1, line).size;
    const slots = FIRST_PRESETS[0].cells.map((cell) => ({ ...cell, playerCode: signed(LINES.find((line) => LINE_CELL[line].area === cell.area) ?? "CM") }));
    const bench = Array.from({ length: 5 }, () => signed(random() < 0.1 ? null : pick(LINES)));
    const playing = new Set([...lineOf.keys()].filter(() => random() < 0.75));
    const plays = new Map([...lineOf.keys()].map((code) => [code, playing.has(code) ? "played" : "didNotPlay"]));
    const mode = { classic: true, lines: lineOf, lineLimits: FIRST_LINE_LIMITS };
    const { substitutions } = autoSubs({ starters: slots, bench }, new Map([...lineOf.keys()].map((code) => [code, []])), plays, { areaLimits: {}, mode }, [], () => []);
    const men = new Map([...lineOf].map(([code, line]) => [code, { positions: [], ...(line && { line }) }]));
    const eleven = afterAutoSubs({ slots, bench, men, stars: new Map(), played: (code) => playing.has(code), limits: FIRST_LINE_LIMITS, classic: true });
    const cameOn = eleven.flatMap((place) => (place.cameOn ? [place.playerCode] : []));
    expect(cameOn.toSorted()).toEqual(substitutions.map(({ on }) => on).toSorted());
  }
});

test("S22.11 a man gone from a classic side counts in his own line, not his slot's, when his sub is picked", () => {
  // Four at the back, a midfielder at right-back among them, and two more defenders further up: he goes, and a
  // sixth defender can't come on for him.
  const lines = ["GK", "DEF", "DEF", "DEF", "CM", "CM", "DEF", "AM", "CM", "DEF", "FWD", "DEF"];
  const lineOf = new Map(lines.map((line, at) => [at + 1, line]));
  const slots = FIRST_PRESETS[0].cells.map((cell, at) => ({ ...cell, playerCode: at + 1 }));
  const [gone, bench] = [5, [12]];
  expect(slots[gone - 1].area).toBe("defence");
  const plays = new Map([...lineOf.keys()].map((code) => [code, "played"]));
  const mode = { classic: true, lines: lineOf, lineLimits: FIRST_LINE_LIMITS };
  const isHim = ({ playerCode }) => playerCode === gone;
  const noPositions = new Map([...lineOf.keys()].map((code) => [code, []]));
  const site = autoSubs({ starters: slots.filter((slot) => !isHim(slot)), bench }, noPositions, plays, { areaLimits: {}, mode }, slots.filter(isHim), () => []);
  expect(site.unfilled).toEqual([gone]);

  const men = new Map([...lineOf].filter(([code]) => code !== gone).map(([code, line]) => [code, { positions: [], line }]));
  const eleven = afterAutoSubs({ slots, bench, men, stars: new Map(), played: () => true, limits: FIRST_LINE_LIMITS, classic: true, leftLines: new Map([[gone, "CM"]]) });
  expect(eleven.filter(({ playerCode }) => playerCode === null)).toHaveLength(1);
  expect(eleven.some(({ cameOn }) => cameOn)).toBe(false);
});

test("the table comes out in the same order with the same points, whichever order the tie-breaks are in", () => {
  const random = seededRandom("tables");
  for (let round = 0; round < 60; round++) {
    const teams = ["Ajax", "Bari", "Celtic", "Derby", "Everton"].slice(0, 4 + (round % 2));
    const tieBreaks = TIE_BREAKS.toSorted(() => random() - 0.5).slice(0, 1 + (round % 3));
    const weeks = Array.from({ length: 6 }, (_, at) => {
      const drawn = teams.toSorted(() => random() - 0.5);
      const fixtures = [];
      for (let next = 0; next < drawn.length; next += 2) fixtures.push({ team: drawn[next], opponent: drawn[next + 1] ?? LEAGUE_AVERAGE });
      return { gameweek: at + 1, byes: [], fixtures, totals: new Map(teams.map((team) => [team, 40 + Math.floor(random() * 4)])) };
    });
    const site = siteTable({ higherWins: true }, teams, weeks, new Map(weeks.map(({ gameweek, totals }) => [gameweek, totals])), tieBreaks);
    const mine = headToHeadTable(teams, weeks, tieBreaks);
    const line = ({ team, won, drawn, lost, points, pointsFor }) => [team, won, drawn, lost, points, pointsFor];
    expect(mine.map(line)).toEqual(site.map(line));
  }
  expect(AVERAGE).toBe(LEAGUE_AVERAGE);
});
