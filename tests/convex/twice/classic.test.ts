// Classic mode written twice: the project's code held to rules written afresh from spec/22 (with the
// parts of spec/05, 06 and 07 it leans on). Random cases from one fixed seed; a case the spec leaves
// open (the reference throws "silent: ...") is skipped and counted.
// The tests under "DIFFERENCE" are the smallest cases left standing, and fail on purpose.
// Left out, as each is an open question for Craig: a line that moves before six starts in a row, as the
// balance of the 38 tips; and a yellow and then a straight red, -3 or -4.

import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";
import * as ref from "../../support/twice/draft-classic";
import { api } from "../../../convex/_generated/api";
import { autoPickOrder } from "../../../convex/draft/autoPickOrder";
import { autoSubs, gameweekPlay, type GameweekPlay } from "../../../convex/lineup/autoSubs";
import { onlyEmptySlots, saveProblems } from "../../../convex/lineup/emptySlots";
import { firstLineup } from "../../../convex/lineup/firstLineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { lineupProblems, type Lineup, type LineupMode, type Placement } from "../../../convex/lineup/lineup";
import { lineOf, lineOfPosition } from "../../../convex/positions/lines";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import { labelPositions, startPosition, type Position } from "../../../convex/positions/positionTables";
import type { Start } from "../../../convex/positions/positions";
import { FIRST_RULES, lineLimitsOf } from "../../../convex/rules/firstRules";
import { checkLeagueRules } from "../../../convex/rules/leagueRulesCheck";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch, scoreGameweek } from "../../../convex/scoring/scoring";
import * as K from "../../../convex/scoring/statKeys";
import { scoreTeam } from "../../../convex/scoring/teamPoints";
import type { MatchStats } from "../../../convex/scoring/values";
import { withDropIn, withSigningsIn, withTradeIn, type SigningPlayers } from "../../../convex/shared/signedIn";
import { DAY_MS } from "../../../convex/shared/time";
import { classicReach, swapRefusal } from "../../../src/myTeam/tactics/classic/classicMoves";
import { fourFourTwo } from "../../support/convex/autoSubs.harness";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules, holdGameweeks, latestRules, rulesRevision, rulesWith } from "../../support/convex/leagueRules.harness";
import { ADMIN, actingAs, ANN, BOB, COMMISSIONER, freshLeague } from "../../support/convex/leagues.harness";
import { openLimits } from "../../support/convex/lineup.harness";
import { FOUR_FOUR_TWO, sent } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, NEXT as WAIVERS_NEXT, PALMER, SAKA, waiverLeague } from "../../support/convex/waivers.harness";
import { CENTRE_BACK, HOLDING, LEFT_WINGER, NUMBER_TEN, RIGHT_BACK, played, times, type Place } from "../../support/convex/positionStarts.harness";

const SEED = 22;
const RUNS = 3000;
const runs = (numRuns = RUNS) => ({ seed: SEED, numRuns });

type Line = ref.Line;
const LINES = ref.LINES;
const tally = new Map<string, { compared: number; silent: number }>();
const notes: string[] = [];
afterAll(() => console.log([...tally].map(([name, { compared, silent }]) => `${name}: ${compared} compared, ${silent} left open by the spec`).concat(notes).join("\n")));

/** What the reference says, or null (counted) where it finds the spec silent. */
function settled<T>(name: string, ask: () => T): { is: T } | null {
  const count = tally.get(name) ?? { compared: 0, silent: 0 };
  tally.set(name, count);
  try {
    const is = ask();
    count.compared += 1;
    return { is };
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith("silent:")) throw error;
    count.silent += 1;
    return null;
  }
}

// ---- Shared makers --------------------------------------------------------------------------------

const lineArb = fc.constantFrom(...LINES);
const lineOrNoneArb = fc.oneof({ weight: 9, arbitrary: lineArb as fc.Arbitrary<Line | null> }, { weight: 1, arbitrary: fc.constant(null) });

/** Limits a commissioner might set, GK left at exactly 1, that some eleven can meet. */
const limitsArb: fc.Arbitrary<ref.Limits> = fc.oneof(
  { weight: 3, arbitrary: fc.constant(ref.DEFAULT_LIMITS) },
  {
    weight: 2,
    arbitrary: fc
      .tuple(...(["DEF", "CM", "AM", "FWD"] as const).map(() => fc.tuple(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 7 }))))
      .map((each) => {
        const [DEF, CM, AM, FWD] = each.map(([min, more]) => ({ min, max: Math.min(11, min + more) }));
        return { GK: { min: 1, max: 1 }, DEF, CM, AM, FWD };
      })
      .filter((limits) => ref.everyValidShape(limits).length > 0),
  },
);
const limitsAsHeld = (limits: ref.Limits) =>
  Object.fromEntries(LINES.map((line) => [line, { minimum: limits[line].min, maximum: limits[line].max }])) as Record<Line, { minimum: number; maximum: number }>;

const CELLS = fourFourTwo.starters.map(({ area, lane }) => ({ area, lane }));
const FIRST_BENCH = 101;
const modeOf = (lines: ReadonlyMap<number, Line | null>, limits: ref.Limits): LineupMode => ({ classic: true, lines, lineLimits: limitsAsHeld(limits) });

/** An eleven inside `limits`, keeper in goal and the rest in any order, with a bench of anyone. */
const teamArb = (benchLine: fc.Arbitrary<Line | null> = lineOrNoneArb) =>
  limitsArb.chain((limits) =>
    fc.record({
      limits: fc.constant(limits),
      eleven: fc.constantFrom(...ref.everyValidShape(limits)).chain((shape) => {
        const outfield = (["DEF", "CM", "AM", "FWD"] as const).flatMap((line) => Array<Line>(shape[line]).fill(line));
        return fc.shuffledSubarray(outfield, { minLength: 10, maxLength: 10 }).map((men): Line[] => ["GK", ...men]);
      }),
      bench: fc.array(benchLine, { maxLength: 8 }),
    }),
  );

function held(eleven: readonly (Line | null)[], bench: readonly (Line | null)[], limits: ref.Limits) {
  const starters: Placement[] = eleven.map((_, index) => ({ playerCode: index + 1, ...CELLS[index] }));
  const benchCodes = bench.map((_, index) => FIRST_BENCH + index);
  const lines = new Map<number, Line | null>([...eleven.map((line, index) => [index + 1, line] as const), ...bench.map((line, index) => [FIRST_BENCH + index, line] as const)]);
  const lineup: Lineup = { starters, bench: benchCodes };
  return { lineup, lines, rules: { ...openLimits(), mode: modeOf(lines, limits) } };
}
const NO_POSITIONS = new Map<number, Position[]>();
/** Who stands in each of the eleven's slots. */
const inSlots = (starters: readonly Pick<Placement, "playerCode" | "area" | "lane">[]) => CELLS.map((cell) => starters.find(({ area, lane }) => area === cell.area && lane === cell.lane)?.playerCode ?? null);

// ---- Lines ----------------------------------------------------------------------------------------

describe("lines", () => {
  test("S22.3 each position's line", () => {
    const names: Record<Position, ref.Position> = { GK: "GK", CB: "CB", FB: "FB", WB: "WB", CDM: "DM", CM: "CM", WM: "WM", CAM: "AM", W: "W", SS: "SS", ST: "ST" };
    for (const [ours, theirs] of Object.entries(names)) expect(lineOfPosition(ours as Position), ours).toBe(ref.lineOfPosition(theirs));
  });

  test("S22.24 a label's line, for every label the site knows", () => {
    const labels = ["Goalkeeper", "Centre Back", "Left Back", "Right Back", "Defensive Midfield", "Central Midfield", "Left Midfield", "Right Midfield", "Attacking Midfield", "Left Wing", "Right Wing", "Secondary Striker", "Centre Forward", "Defender", "Midfielder", "Attacker"];
    for (const label of labels) {
      const ours = lineOf({ starts: [], adminLine: null, labelPositions: labelPositions(label)!, thresholds: FIRST_THRESHOLDS, judgedBefore: null });
      expect(ours, label).toMatchObject({ line: ref.lineFromLabel(label, null), source: "label" });
    }
  });

  const PLACE: Record<Line, Place> = { GK: { formation: "4-2-3-1", line: 0, place: 0 }, DEF: CENTRE_BACK, CM: HOLDING, AM: NUMBER_TEN, FWD: { formation: "4-2-3-1", line: 4, place: 0 } };
  const NOWHERE: Place = { formation: null, line: null, place: null } as unknown as Place;
  const placeOf = (line: Line | null) => (line === null ? NOWHERE : PLACE[line]);
  /** Runs of starts, oldest first, as a season gives them. */
  const startsArb = fc.array(fc.tuple(fc.constantFrom<Line | null>("DEF", "CM", "AM", "FWD", "DEF", "CM", null), fc.integer({ min: 1, max: 17 })), { maxLength: 8 }).map((spells) => spells.flatMap(([line, count]) => Array<Line | null>(count).fill(line)));

  test("the starts' places are the lines they stand for", () => {
    for (const line of LINES) expect(lineOfPosition(startPosition(PLACE[line])!), line).toBe(line);
    expect(startPosition(NOWHERE)).toBeNull();
    expect([RIGHT_BACK, LEFT_WINGER].map((place) => lineOfPosition(startPosition(place)!))).toEqual(["DEF", "AM"]);
  });

  test("S22.5 S22.6 S22.7 S22.24 worked out at one go from his starts, label and the admin", () => {
    fc.assert(
      fc.property(startsArb, fc.option(lineArb, { freq: 6 }), fc.option(fc.constantFrom("Midfielder", "Attacker", "Left Wing")), fc.record({ flagAfter: fc.integer({ min: 1, max: 4 }), more: fc.integer({ min: 1, max: 6 }) }), (lines, admin, label, { flagAfter, more }) => {
        const thresholds = { flagAfter, removeAfter: flagAfter + more };
        const answer = settled("his line, worked out at one go", () =>
          ref.lineOfPlayer({ admin, starts: lines.toReversed(), label: { detailed: label, broad: null } }, { warnAfter: thresholds.flagAfter, moveAfter: thresholds.removeAfter }),
        );
        if (answer === null) return;
        const ours = lineOf({ starts: played(...lines.map(placeOf)), adminLine: admin, labelPositions: label === null ? [] : labelPositions(label)!, thresholds, judgedBefore: null });
        expect(ours.line).toBe(answer.is?.line ?? null);
        expect(ours.source).toBe(answer.is?.from ?? null);
      }),
      runs(),
    );
  });

  test("S22.6 only starts before the league's own passed deadline count", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<Line>("DEF", "CM", "AM"), { minLength: 1, maxLength: 30 }), fc.integer({ min: 0, max: 32 }), (lines, day) => {
        // Start n kicks off on day n, over a clock change or not: a deadline is a moment, on the hour before day `day`.
        const judgedBefore = day * DAY_MS;
        const counted = lines.filter((_, index) => (index + 1) * DAY_MS < judgedBefore);
        const answer = settled("his line at a deadline", () => ref.lineFromStarts(counted.toReversed()));
        if (answer === null) return;
        const ours = lineOf({ starts: played(...lines.map(placeOf)) as Start[], adminLine: null, labelPositions: [], thresholds: FIRST_THRESHOLDS, judgedBefore });
        expect(ours.line).toBe(answer.is);
      }),
      runs(),
    );
  });

  /** His line after each start, as a manager sees it week by week: the reference holds the line he had.
   *  It stops at the first week most of his starts are in a line he has never held: whether that alone
   *  moves him, before six in a row, is the open question. */
  function weekByWeek(lines: readonly Line[]) {
    const weeks: { spec: { line: Line | null; warned: boolean; moved: boolean }; code: { line: Line | null; warned: boolean; moved: boolean } }[] = [];
    const everHeld = new Set<Line>();
    let heldLine: Line | null = null;
    for (let count = 1; count <= lines.length; count += 1) {
      const soFar = lines.slice(0, count);
      const newestFirst = soFar.toReversed();
      const most = ref.lineWithMostStarts(newestFirst)!;
      if (heldLine !== null && !everHeld.has(most)) break;
      const before: Line | null = heldLine;
      const change: { is: ref.LineChange } | null = before === null ? null : settled("his line week by week", () => ref.lineChange(before, newestFirst));
      if (before !== null && change === null) break;
      const now: Line = change?.is.state === "moved" ? change.is.to : (before ?? most);
      heldLine = now;
      everHeld.add(now);
      const code = lineOf({ starts: played(...soFar.map(placeOf)), adminLine: null, labelPositions: [], thresholds: FIRST_THRESHOLDS, judgedBefore: null });
      weeks.push({
        spec: { line: now, warned: change?.is.state === "warned", moved: change?.is.state === "moved" },
        code: { line: code.line, warned: code.flagged !== null, moved: before !== null && code.line !== before },
      });
    }
    return weeks;
  }

  test("S22.5 S22.6 week by week, he moves after 6 starts in a row in the other line, warned after 3", () => {
    let moves = 0;
    const spell = (most: number) => fc.tuple(fc.constantFrom<Line>("DEF", "CM", "AM"), fc.integer({ min: 1, max: most }));
    fc.assert(
      fc.property(fc.tuple(spell(20), fc.array(spell(8), { maxLength: 8 })), ([first, later]) => {
        const weeks = weekByWeek([first, ...later].flatMap(([line, count]) => Array<Line>(count).fill(line)).slice(0, 38));
        expect(weeks.map(({ code }) => code)).toEqual(weeks.map(({ spec }) => spec));
        moves += weeks.filter(({ spec }) => spec.moved).length;
      }),
      runs(),
    );
    expect(moves).toBeGreaterThan(500);
  });

  test("S22.6 ten starts at DM then a run at CB: warned at 3, moved at 6", () => {
    const shown = weekByWeek([...Array<Line>(10).fill("CM"), ...Array<Line>(6).fill("DEF")]).slice(10).map(({ code }) => `${code.line}${code.warned ? " warned" : ""}${code.moved ? " moved" : ""}`);
    expect(shown).toEqual(["CM", "CM", "CM warned", "CM warned", "CM warned", "DEF moved"]);
  });
});

// ---- The lineup -----------------------------------------------------------------------------------

describe("the lineup", () => {
  test("S22.8 S22.9 S05.49 which elevens stand, empty slots and all", () => {
    fc.assert(
      fc.property(limitsArb, fc.array(fc.option(lineArb, { freq: 8 }), { minLength: 11, maxLength: 11 }), (limits, slots) => {
        const answer = settled("which elevens stand", () => ref.limitsBroken(slots, limits));
        if (answer === null) return;
        const { lineup, rules } = held(slots, [], limits);
        const short: Lineup = { starters: lineup.starters.filter((_, index) => slots[index] !== null), bench: [] };
        const problems = lineupProblems(short, NO_POSITIONS, rules);
        expect(onlyEmptySlots(problems)).toBe(answer.is.length === 0);
        expect(saveProblems(short, NO_POSITIONS, rules).length === 0).toBe(answer.is.length === 0);
        for (const broken of answer.is) {
          expect(problems).toContainEqual(expect.objectContaining(broken.rule === "at most" ? { kind: "lineAboveMaximum", line: broken.line, maximum: broken.limit } : { kind: "lineBelowMinimum", line: broken.line, minimum: broken.limit }));
        }
      }),
      runs(),
    );
    // Every shape there is of eleven named men, under the first limits.
    let shapes = 0;
    for (let GK = 0; GK <= 11; GK++) for (let DEF = 0; GK + DEF <= 11; DEF++) for (let CM = 0; GK + DEF + CM <= 11; CM++) for (let AM = 0; GK + DEF + CM + AM <= 11; AM++) {
      const count = { GK, DEF, CM, AM, FWD: 11 - GK - DEF - CM - AM };
      const eleven = LINES.flatMap((line) => Array<Line>(count[line]).fill(line));
      const { lineup, rules } = held(eleven, [], ref.DEFAULT_LIMITS);
      expect(lineupProblems(lineup, NO_POSITIONS, rules).length === 0, JSON.stringify(count)).toBe(ref.lineupStands(eleven, ref.DEFAULT_LIMITS));
      shapes += 1;
    }
    expect(shapes).toBe(1365);
    expect(limitsAsHeld(ref.DEFAULT_LIMITS)).toEqual(lineLimitsOf({}));
  });

  test("S22.9 S05.65 which limits the commissioner may save", () => {
    const anyLimit = fc.record({ min: fc.integer({ min: -1, max: 12 }), max: fc.integer({ min: -1, max: 13 }) });
    const few = fc.record({ min: fc.integer({ min: 0, max: 3 }), max: fc.integer({ min: 2, max: 11 }) });
    const each = fc.oneof({ weight: 1, arbitrary: anyLimit }, { weight: 9, arbitrary: few });
    fc.assert(
      fc.property(fc.record({ GK: fc.constant({ min: 1, max: 1 }), DEF: each, CM: each, AM: each, FWD: each }), (limits) => {
        const answer = settled("limits the commissioner may save", () => ref.limitsMaySave(limits));
        if (answer === null) return;
        let ours = true;
        try {
          checkLeagueRules(rulesWith({ lineLimits: limitsAsHeld(limits) }), 38);
        } catch {
          ours = false;
        }
        expect(ours).toBe(answer.is);
      }),
      runs(),
    );
  });

  test("S05.74 S22.8 S22.21 which swaps the Tactics tab allows, and the server saves", () => {
    fc.assert(
      fc.property(teamArb(), ({ limits, eleven, bench }) => {
        const { lineup, lines, rules } = held(eleven, bench, limits);
        const draft = { ...lineup, starters: [...lineup.starters], bench: [...lineup.bench] } as unknown as Parameters<typeof swapRefusal>[0];
        const tactics = { lineLimits: limitsAsHeld(limits), lineOf: (code: number) => lines.get(code) ?? null };
        eleven.forEach((_, out) => {
          const allowed: number[] = [];
          bench.forEach((line, on) => {
            const answer = settled("swaps", () => ref.swap(eleven, out, line, limits));
            if (answer === null) return;
            const swap = { on: FIRST_BENCH + on, off: out + 1 };
            expect(swapRefusal(draft, swap, tactics) === null).toBe(answer.is.ok);
            const after = { starters: lineup.starters.map((starter) => (starter.playerCode === swap.off ? { ...starter, playerCode: swap.on } : starter)), bench: lineup.bench.map((code) => (code === swap.on ? swap.off : code)) };
            expect(saveProblems(after, NO_POSITIONS, rules).length === 0).toBe(answer.is.ok);
            if (answer.is.ok) allowed.push(swap.on);
          });
          expect(classicReach(draft, out + 1, tactics)).toEqual(allowed);
        });
      }),
      runs(600),
    );
  });
});

// ---- Who played, and auto-subs --------------------------------------------------------------------

const PLAYS: Record<GameweekPlay, boolean | null> = { played: true, didNotPlay: false, stillToPlay: null };
const playArb = fc.constantFrom<GameweekPlay>("played", "played", "played", "didNotPlay");

function bothSubs(name: string, eleven: readonly (Line | null)[], bench: readonly (Line | null)[], limits: ref.Limits, startersPlay: readonly GameweekPlay[], benchPlay: readonly GameweekPlay[], gone: readonly number[] = []) {
  const man = (code: number, line: Line | null, play: GameweekPlay): ref.Man => ({ id: String(code), line, played: PLAYS[play] });
  const answer = settled(name, () =>
    ref.autoSubs(eleven.map((line, index) => (gone.includes(index) ? { id: null, line } : man(index + 1, line, startersPlay[index]))), bench.map((line, index) => man(FIRST_BENCH + index, line, benchPlay[index])), limits),
  );
  const { lineup, lines, rules } = held(eleven, bench, limits);
  const plays = new Map<number, GameweekPlay>([...eleven.map((_, index) => [index + 1, startersPlay[index]] as const), ...bench.map((_, index) => [FIRST_BENCH + index, benchPlay[index]] as const)]);
  const vacated = lineup.starters.filter((_, index) => gone.includes(index));
  const inSquad: Lineup = { ...lineup, starters: lineup.starters.filter((_, index) => !gone.includes(index)) };
  const positions = new Map([...lines.keys()].map((code) => [code, [] as Position[]]));
  const subs = autoSubs(inSquad, positions, plays, rules, vacated);
  const code = inSlots([...subs.lineup.starters, ...vacated.filter(({ playerCode }) => subs.unfilled.includes(playerCode))]).map((each) => (each !== null && subs.unfilled.includes(each) ? null : each));
  return { spec: answer === null ? null : answer.is.eleven.map((id) => (id === null ? null : Number(id))), code, subs, inSquad, lines, plays };
}

describe("who played, and auto-subs", () => {
  test("S05.4 S05.70 whether he played, one match, two or none", () => {
    const matchArb = fc.record({ minutes: fc.constantFrom(0, 0, 1, 59, 90), state: fc.constantFrom("to come", "under way", "finished", "postponed out of the gameweek" as const) }).filter(({ minutes, state }) => minutes === 0 || state === "finished" || state === "under way") as fc.Arbitrary<ref.MatchPlayed>;
    fc.assert(
      fc.property(fc.array(matchArb, { maxLength: 2 }), (matches) => {
        const answer = settled("whether he played", () => ref.playedInGameweek(matches))!;
        const ours = gameweekPlay(matches.map(({ minutes, state }) => ({ minutes, finished: state === "finished", postponed: state === "postponed out of the gameweek" })));
        expect(PLAYS[ours]).toBe(answer.is);
      }),
      runs(),
    );
  });

  test("S22.11 S22.12 S22.23 S05.52 auto-subs on an eleven whose men all have a line, some gone from the squad", () => {
    fc.assert(
      fc.property(
        teamArb().chain((team) =>
          fc.record({
            team: fc.constant(team),
            startersPlay: fc.array(playArb, { minLength: 11, maxLength: 11 }),
            benchPlay: fc.array(fc.constantFrom<GameweekPlay>("played", "played", "didNotPlay", "stillToPlay"), { minLength: 8, maxLength: 8 }),
            gone: fc.uniqueArray(fc.integer({ min: 0, max: 10 }), { maxLength: 2 }),
          }),
        ),
        ({ team: { limits, eleven, bench }, startersPlay, benchPlay, gone }) => {
          const { spec, code } = bothSubs("auto-subs", eleven, bench, limits, startersPlay, benchPlay, gone);
          if (spec !== null) expect(code).toEqual(spec);
        },
      ),
      runs(),
    );
  });

  test("S05.71 S22.11 auto-subs where a starter lost his line before the deadline", () => {
    // Who comes on, not which of two empty slots he is shown in: the spec doesn't say whether the man
    // with no line counts for the line still short, and a man scores by his line whatever slot he
    // fills (S22.19).
    const men = (slots: readonly (number | null)[]) => slots.filter((code) => code !== null).toSorted((one, other) => one - other);
    fc.assert(
      fc.property(teamArb(), fc.integer({ min: 1, max: 10 }), fc.array(playArb, { minLength: 11, maxLength: 11 }), fc.array(playArb, { minLength: 8, maxLength: 8 }), ({ limits, eleven, bench }, lost, startersPlay, benchPlay) => {
        const { spec, code } = bothSubs("auto-subs, a starter with no line", eleven.map((line, index) => (index === lost ? null : line)), bench, limits, startersPlay, benchPlay);
        if (spec !== null) expect(men(code)).toEqual(men(spec));
      }),
      runs(),
    );
  });

  test("S05.71 S22.11 smallest: a back three, one with no line; the bench is a CM then a DEF", () => {
    const eleven: (Line | null)[] = ["GK", "DEF", "DEF", null, "CM", "CM", "CM", "CM", "AM", "FWD", "FWD"];
    const { spec, code, subs } = bothSubs("smallest", eleven, ["CM", "DEF"], ref.DEFAULT_LIMITS, Array<GameweekPlay>(11).fill("played"), ["played", "played"]);
    expect({ cameOn: code[3], stillWrong: subs.carriedProblems }).toEqual({ cameOn: spec![3], stillWrong: [] });
  });

  test("S05.5 where the league lets two start in goal, a keeper is still only replaced by a keeper", () => {
    const limits: ref.Limits = { ...ref.DEFAULT_LIMITS, GK: { min: 1, max: 2 } };
    const eleven: Line[] = ["GK", "DEF", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "FWD", "FWD"];
    const plays = Array<GameweekPlay>(11).fill("played").with(9, "didNotPlay");
    const { spec, code } = bothSubs("two in goal", eleven, ["GK", "FWD"], limits, plays, ["played", "played"]);
    expect(code[9]).toBe(spec![9]);
  });
});

// ---- A starter leaving ----------------------------------------------------------------------------

describe("a starter leaving the squad", () => {
  type Leaving = { outs: number[]; signed: (Line | null)[] };
  const SIGNED = 201;
  function setUp({ limits, eleven, bench }: { limits: ref.Limits; eleven: Line[]; bench: (Line | null)[] }, { outs, signed }: Leaving) {
    const { lineup, lines, rules } = held(eleven, bench, limits);
    signed.forEach((line, index) => lines.set(SIGNED + index, line));
    const inSquad = new Set([...lines.keys()].filter((code) => !outs.includes(code - 1)));
    const players: SigningPlayers = { positions: new Map([...lines.keys()].map((code) => [code, []])), rules, ratingsOf: () => [], inSquad };
    const row = { starters: lineup.starters, bench: lineup.bench } as unknown as Parameters<typeof withDropIn>[0];
    return { row, players };
  }
  const leavingArb = fc.record({
    team: teamArb(),
    outs: fc.uniqueArray(fc.integer({ min: 0, max: 10 }), { minLength: 1, maxLength: 3 }),
    signed: fc.array(lineOrNoneArb, { minLength: 3, maxLength: 3 }),
  });

  /** The reference taken one swap at a time, each man signed joining the bench where he doesn't go in. */
  function inTurn({ limits, eleven, bench }: { limits: ref.Limits; eleven: Line[]; bench: (Line | null)[] }, outs: number[], signed: ((Line | null) | undefined)[]) {
    const slots: (number | null)[] = eleven.map((_, index) => index + 1);
    const lines: (Line | null)[] = [...eleven];
    let sitting = bench.map((line, index) => ({ id: String(FIRST_BENCH + index), line }));
    outs.forEach((out, index) => {
      const line = signed[index];
      const man = line === undefined ? null : { id: String(SIGNED + index), line };
      const { inSlot, bench: after } = ref.starterLeaves(lines, out, sitting, man, limits);
      const everyone = [...sitting, ...(man === null ? [] : [man])];
      slots[out] = inSlot === null ? null : Number(inSlot);
      if (inSlot !== null) lines[out] = everyone.find(({ id }) => id === inSlot)!.line;
      sitting = after.map((id) => everyone.find((each) => each.id === id)!);
    });
    return { slots, bench: sitting.map(({ id }) => Number(id)) };
  }
  const asLeft = (row: { starters: readonly Placement[]; bench: readonly number[] }, players: SigningPlayers, joined: number[]) => {
    const slots = inSlots(row.starters).map((code) => (code !== null && players.inSquad.has(code) ? code : null));
    const bench = row.bench.filter((code) => players.inSquad.has(code));
    // A man in the squad and not named joins the end of the bench as the row is read (lineup.ts `reconciled`).
    return { slots, bench: [...bench, ...joined.filter((code) => !bench.includes(code) && !slots.includes(code))] };
  };

  /** The reference for men signed for `outs` in one waiver run. */
  function inOneRun({ limits, eleven, bench }: { limits: ref.Limits; eleven: Line[]; bench: (Line | null)[] }, outs: number[], signed: (Line | null)[]) {
    const { slots, bench: after } = ref.startersSignedFor(
      eleven,
      bench.map((line, index) => ({ id: String(FIRST_BENCH + index), line })),
      outs.map((index, bid) => ({ index, signed: { id: String(SIGNED + bid), line: signed[bid] } })),
      limits,
    );
    return { slots: slots.map((id, index) => (id === null ? null : id.startsWith("starter") ? index + 1 : Number(id))), bench: after.map(Number) };
  }

  test("S05.76 men signed for starters in one run, one, two or three", () => {
    let known = 0;
    let forOthers = 0;
    fc.assert(
      fc.property(leavingArb, ({ team, outs, signed: all }) => {
        const signed = all.slice(0, outs.length);
        const { row, players } = setUp(team, { outs, signed });
        const answer = settled("men signed for starters", () => inOneRun(team, outs, signed))!.is;
        // Two faults have tests of their own under DIFFERENCE, so the cases they reach are left out here:
        // a man in an earlier bid's slot, whose own swap's slot a sub then fills (#4541), and, with three
        // bids, a man signed coming in for another starter, as the men signed wait in the wrong order.
        const inAnothersSlot = outs.some((out) => (answer.slots[out] ?? 0) >= SIGNED && outs[answer.slots[out]! - SIGNED] !== out);
        const slotSkipped = outs.some((out, bid) => answer.slots[out] !== null && outs.slice(0, bid).some((earlier) => answer.slots[earlier] === SIGNED + bid));
        if (slotSkipped || (inAnothersSlot && outs.length === 3)) {
          known += 1;
          return;
        }
        if (inAnothersSlot) forOthers += 1;
        const ours = withSigningsIn(row, outs.map((out, index) => ({ dropped: out + 1, signed: SIGNED + index })), players) ?? row;
        const left = asLeft(ours, players, outs.map((_, index) => SIGNED + index));
        // The order of the men signed among themselves is the test on the server (two bids in one run).
        const orderOfOld = (bench: number[]) => ({ old: bench.filter((code) => code < SIGNED), signed: bench.filter((code) => code >= SIGNED).toSorted(), signedLast: bench.findLastIndex((code) => code < SIGNED) < bench.filter((code) => code < SIGNED).length });
        expect({ slots: left.slots, bench: orderOfOld(left.bench) }).toEqual({ slots: answer.slots, bench: orderOfOld(answer.bench) });
      }),
      runs(),
    );
    notes.push(`men signed for starters: ${known} left out for the two faults under DIFFERENCE, ${forOthers} with a man in another's slot compared`);
  });

  test("S05.76 two bids won in one run: the keeper signed for a midfielder is on the bench when the old keeper goes", () => {
    const team = { limits: ref.DEFAULT_LIMITS, eleven: ["GK", "DEF", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "FWD", "FWD"] as Line[], bench: ["CM"] as Line[] };
    const signed: Line[] = ["GK", "DEF"];
    const { row, players } = setUp(team, { outs: [5, 0], signed });
    const ours = asLeft(withSigningsIn(row, [{ dropped: 6, signed: SIGNED }, { dropped: 1, signed: SIGNED + 1 }], players) ?? row, players, [SIGNED, SIGNED + 1]);
    expect(ours).toEqual(inOneRun(team, [5, 0], signed));
  });

  test("DIFFERENCE S05.76 #4541 two bids won in one run: the second man takes the first slot, and a sub who fits must take his", () => {
    // Three DEF, the fewest. A keeper is won for one, who can't take the slot; the DEF won for a CM can.
    const team = { limits: ref.DEFAULT_LIMITS, eleven: ["GK", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "AM", "FWD", "FWD"] as Line[], bench: ["CM"] as Line[] };
    const signed: Line[] = ["GK", "DEF"];
    const { row, players } = setUp(team, { outs: [1, 4], signed });
    const ours = asLeft(withSigningsIn(row, [{ dropped: 2, signed: SIGNED }, { dropped: 5, signed: SIGNED + 1 }], players) ?? row, players, [SIGNED, SIGNED + 1]);
    expect(ours).toEqual(inOneRun(team, [1, 4], signed));
  });

  test("S05.79 S05.92 a starter dropped, and S05.78 one traded for one", () => {
    fc.assert(
      fc.property(leavingArb, ({ team, outs: [out], signed: [line] }) => {
        const dropped = setUp(team, { outs: [out], signed: [] });
        const drop = settled("a starter dropped", () => inTurn(team, [out], []));
        expect(asLeft(withDropIn(dropped.row, out + 1, dropped.players) ?? dropped.row, dropped.players, [])).toEqual({ slots: drop!.is.slots, bench: drop!.is.bench });
        const traded = setUp(team, { outs: [out], signed: [line] });
        const trade = settled("one traded for one", () => inTurn(team, [out], [line]));
        expect(asLeft(withTradeIn(traded.row, { arriving: [SIGNED], departed: [out + 1] }, traded.players) ?? traded.row, traded.players, [SIGNED])).toEqual({ slots: trade!.is.slots, bench: trade!.is.bench });
      }),
      runs(),
    );
  });

  test("S05.76 S05.79 the league lets two start in goal: drop a striker and a bench keeper must not take his place", () => {
    const team = { limits: { ...ref.DEFAULT_LIMITS, GK: { min: 1, max: 2 } }, eleven: ["GK", "DEF", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "FWD", "FWD"] as Line[], bench: ["GK", "FWD"] as Line[] };
    const { row, players } = setUp(team, { outs: [9], signed: [] });
    const ours = asLeft(withDropIn(row, 10, players) ?? row, players, []);
    expect(ours.slots[9]).toBe(ref.starterLeaves(team.eleven, 9, [{ id: "101", line: "GK" }, { id: "102", line: "FWD" }], null, team.limits).inSlot === "102" ? 102 : null);
  });
});

// ---- Points ---------------------------------------------------------------------------------------

const statsArb: fc.Arbitrary<ref.Stats> = fc.record({
  minutes: fc.constantFrom(0, 1, 30, 59, 60, 61, 90),
  goals: fc.constantFrom(0, 0, 1, 2, 3),
  assists: fc.constantFrom(0, 0, 1, 2),
  concededWhileOn: fc.integer({ min: 0, max: 7 }),
  saves: fc.integer({ min: 0, max: 11 }),
  tackles: fc.integer({ min: 0, max: 8 }),
  interceptions: fc.integer({ min: 0, max: 6 }),
  blockedShots: fc.integer({ min: 0, max: 5 }),
  recoveries: fc.integer({ min: 0, max: 15 }),
  clearances: fc.integer({ min: 0, max: 17 }),
  yellow: fc.boolean(),
  sentOff: fc.constantFrom("no", "no", "no", "second yellow", "straight red"),
  ownGoals: fc.constantFrom(0, 0, 0, 1, 2),
  penaltiesMissed: fc.constantFrom(0, 0, 0, 1, 2),
  penaltiesSaved: fc.constantFrom(0, 0, 0, 1, 2),
});
/** As the feed stores it: the clean sheet from his minutes and what was let in while he was on, a
 *  second yellow with or without the red counted beside it, and a stat of 0 left out. */
function recordOf(s: ref.Stats, redToo = false): MatchStats {
  const all = {
    [K.MINUTES_STAT]: s.minutes, [K.GOALS]: s.goals, [K.ASSISTS]: s.assists, [K.GOALS_CONCEDED]: s.concededWhileOn, [K.SAVES]: s.saves,
    [K.CLEAN_SHEETS]: s.minutes >= 60 && s.concededWhileOn === 0 ? 1 : 0,
    [K.TACKLES]: s.tackles, [K.INTERCEPTIONS]: s.interceptions, [K.BLOCKS]: s.blockedShots, [K.RECOVERIES]: s.recoveries, [K.CLEARANCES]: s.clearances,
    [K.YELLOW_CARDS]: s.yellow || s.sentOff === "second yellow" ? 1 : 0,
    [K.RED_CARDS]: s.sentOff === "straight red" || (s.sentOff === "second yellow" && redToo) ? 1 : 0,
    [K.SECOND_YELLOWS]: s.sentOff === "second yellow" ? 1 : 0,
    [K.OWN_GOALS]: s.ownGoals, [K.PENALTIES_MISSED]: s.penaltiesMissed, [K.PENALTIES_SAVED]: s.penaltiesSaved,
  };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== 0));
}

const NOTHING: ref.Stats = { minutes: 0, goals: 0, assists: 0, concededWhileOn: 0, saves: 0, tackles: 0, interceptions: 0, blockedShots: 0, recoveries: 0, clearances: 0, yellow: false, sentOff: "no", ownGoals: 0, penaltiesMissed: 0, penaltiesSaved: 0 };
/** As the feed gives a match (S07.4): an unused substitute has no stats at all. A yellow then a
 *  straight red is left out, as the spec doesn't price it. */
const playedOrNotArb = statsArb.map((stats): ref.Stats => (stats.minutes === 0 ? NOTHING : { ...stats, yellow: stats.yellow && stats.sentOff !== "straight red" }));

describe("points", () => {
  test("S22.13 to S22.19 one match, by line, each part and the total", () => {
    fc.assert(
      fc.property(lineArb, statsArb, fc.boolean(), (line, stats, redToo) => {
        const answer = settled("one match's points", () => ref.matchPoints(line, stats));
        if (answer === null) return;
        const { total, categories } = scoreMatch(recordOf(stats, redToo), CLASSIC_SCORING, line);
        expect(total).toBe(answer.is.total);
        const by = (...keys: string[]) => categories.filter(({ stat }) => keys.includes(stat)).reduce((sum, { points }) => sum + points!, 0);
        const ours = { appearance: by(K.MINUTES_STAT), goals: by(K.GOALS), assists: by(K.ASSISTS), cleanSheet: by(K.CLEAN_SHEETS), goalsConceded: by(K.GOALS_CONCEDED), saves: by(K.SAVES), cards: by(K.YELLOW_CARDS, K.RED_CARDS), ownGoals: by(K.OWN_GOALS), penaltiesMissed: by(K.PENALTIES_MISSED), penaltiesSaved: by(K.PENALTIES_SAVED) };
        const { total: _total, defcon, ...theirs } = answer.is;
        for (const [part, points] of Object.entries(theirs)) expect(ours[part as keyof typeof ours] + 0, part).toBe(points + 0);
        expect(categories.filter(({ stat }) => stat.includes("classic_")).reduce((sum, { points }) => sum + points!, 0)).toBe(defcon);
      }),
      runs(),
    );
  });

  test("S03.14 a double, a single and a blank gameweek, both matches or the best", () => {
    fc.assert(
      fc.property(lineArb, fc.array(statsArb, { maxLength: 2 }), fc.boolean(), (line, matches, best) => {
        const answer = settled("a man's gameweek", () => ref.gameweekPoints(line, matches, best ? "best match" : "both"));
        if (answer === null) return;
        expect(scoreGameweek(matches.map((stats) => scoreMatch(recordOf(stats), CLASSIC_SCORING, line)), best ? "bestMatch" : "bothMatches").points).toBe(answer.is);
      }),
      runs(),
    );
  });

  test("S22.12 S22.19 S14.45 a team's gameweek, auto-subs in and an unfilled slot scoring nothing", () => {
    fc.assert(
      fc.property(teamArb(), fc.array(fc.array(playedOrNotArb, { minLength: 1, maxLength: 2 }), { minLength: 19, maxLength: 19 }), fc.boolean(), ({ limits, eleven, bench }, gameweeks, best) => {
        const everyLine = [...eleven, ...bench];
        const playOf = (index: number): GameweekPlay => (gameweeks[index].some(({ minutes }) => minutes > 0) ? "played" : "didNotPlay");
        const both = bothSubs("a team's auto-subs", eleven, bench, limits, eleven.map((_, index) => playOf(index)), bench.map((_, index) => playOf(11 + index)));
        if (both.spec === null) return;
        const codeOf = (index: number) => (index < 11 ? index + 1 : FIRST_BENCH + index - 11);
        const answer = settled("a team's gameweek", () => {
          const points = new Map(everyLine.flatMap((line, index) => (line === null ? [] : [[String(codeOf(index)), () => ref.gameweekPoints(line, gameweeks[index], best ? "best match" : "both")] as const])));
          return ref.teamPoints(both.spec!.map((code) => (code === null ? null : String(code))), (id) => points.get(id)!());
        });
        if (answer === null) return;
        const team = scoreTeam({
          lineup: both.inSquad,
          matches: new Map(everyLine.map((_, index) => [codeOf(index), gameweeks[index].map((stats) => ({ record: recordOf(stats), final: true }))])),
          set: CLASSIC_SCORING,
          doubleGameweekRule: best ? "bestMatch" : "bothMatches",
          substitutions: both.subs.substitutions.map(({ off, on, area, lane }) => ({ off, on, cell: { area, lane } })),
          positionless: both.subs.positionless,
          benchCells: new Map(both.inSquad.bench.map((code) => [code, { area: "midfield", lane: "centre" } as const])),
          lines: both.lines,
        });
        expect(team.total).toBe(answer.is);
      }),
      runs(1500),
    );
  });

  test("S22.25 auto-pick's fallback order, last season's points at his line", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.record({ code: fc.integer({ min: 1, max: 400 }), name: fc.constantFrom("Saka", "Palmer", "Ødegaard", "Zinchenko", "Abbott", "Álvarez", "Watkins", "Neto", "Rice") }), { selector: ({ name }) => name, maxLength: 9 }).map((players) => players.map((player, index) => ({ ...player, code: player.code * 10 + index }))),
        fc.array(fc.option(fc.integer({ min: -3, max: 6 })), { minLength: 9, maxLength: 9 }),
        (players, points) => {
          const answer = settled("the fallback order", () => ref.fallbackOrder(players.map((player, index) => ({ ...player, lastSeason: points[index] }))));
          const held = new Map(players.flatMap(({ code }, index) => (points[index] === null ? [] : [[code, points[index]!] as const])));
          expect(autoPickOrder(players, { queue: [], doNotDraft: [] }, [], held)).toEqual(answer!.is.map(({ code }) => code));
        },
      ),
      runs(),
    );
  });
});

// ---- The first lineup -----------------------------------------------------------------------------

describe("the first lineup", () => {
  /** A drafted squad: enough for a side, each man with the positions and line a real one has. */
  const KINDS: [Position[], Line][] = [[["CB"], "DEF"], [["FB"], "DEF"], [["FB", "WB"], "DEF"], [["CB", "FB"], "DEF"], [["CDM", "CM"], "CM"], [["CM"], "CM"], [["CM", "CAM"], "CM"], [["CAM"], "AM"], [["W"], "AM"], [["CAM", "W"], "AM"], [["ST"], "FWD"], [["SS", "ST"], "FWD"], [["W", "ST"], "FWD"]];
  const squadArb = fc.tuple(fc.integer({ min: 1, max: 2 }), fc.array(fc.constantFrom(...KINDS), { minLength: 11, maxLength: 14 })).chain(([keepers, men]) => {
    const squad: [Position[], Line][] = [...Array.from({ length: keepers }, (): [Position[], Line] => [["GK"], "GK"]), ...men];
    return fc.shuffledSubarray(squad, { minLength: squad.length, maxLength: squad.length });
  });
  /** Whether the squad holds an eleven inside the limits. */
  const fieldable = (squad: [Position[], Line][]) => {
    const have = (line: Line) => squad.filter(([, each]) => each === line).length;
    return ref.everyValidShape(ref.DEFAULT_LIMITS).some((shape) => LINES.every((line) => shape[line] <= have(line)));
  };
  const first = (squad: [Position[], Line | null][]) => {
    const lines = new Map(squad.map(([, line], index) => [index + 1, line] as const));
    const positions = new Map(squad.map(([held], index) => [index + 1, held] as const));
    const rules = { ...FIRST_RULES, mode: modeOf(lines, ref.DEFAULT_LIMITS) };
    const lineup = firstLineup([...lines.keys()], positions, rules);
    return { lineup, problems: lineupProblems(lineup, positions, rules) };
  };

  test("how often, for a squad of 15 with at least 2 GK, 4 DEF, 3 CM and AM together and 2 FWD", () => {
    const usual = fc.array(fc.constantFrom(...KINDS), { minLength: 13, maxLength: 13 }).chain((men) => {
      const squad: [Position[], Line][] = [[["GK"], "GK"], [["GK"], "GK"], ...men];
      return fc.shuffledSubarray(squad, { minLength: 15, maxLength: 15 });
    });
    const have = (squad: [Position[], Line][], ...lines: Line[]) => squad.filter(([, line]) => lines.includes(line)).length;
    const [all, short] = [[], []] as [unknown[], [Position[], Line][][]];
    fc.assert(
      fc.property(usual, (squad) => {
        if (have(squad, "DEF") < 4 || have(squad, "CM", "AM") < 3 || have(squad, "FWD") < 2 || !fieldable(squad)) return;
        all.push(squad);
        if (first(squad).problems.length > 0) short.push(squad);
      }),
      runs(2000),
    );
    const shown = short.slice(0, 4).map((squad) => `  ${squad.map(([held, line]) => `${held.join("/")}=${line}`).join(", ")}: ${JSON.stringify(first(squad).problems)}`);
    notes.push(`first lineup, usual squads of 15: ${short.length} of ${all.length} that can field an eleven are set out short or outside the limits, such as`, ...shown);
  });

  test("S05.49 S22.8 a squad that can field a valid eleven is never first set out a man short", () => {
    let fields = 0;
    let short = 0;
    fc.assert(
      fc.property(squadArb, (squad) => {
        if (!fieldable(squad)) return;
        fields += 1;
        if (first(squad).problems.length > 0) short += 1;
      }),
      runs(1500),
    );
    console.log(`first lineup: ${short} of ${fields} squads that can field an eleven are set out with a gap or outside the limits`);
    fc.assert(fc.property(squadArb.filter(fieldable), (squad) => {
      expect(first(squad).problems).toEqual([]);
    }), runs(1500));
  });

  test("S22.21 S05.69 a man whose line has gone is never put in the first lineup", () => {
    const men: [Position[], Line | null][] = [[["GK"], "GK"], [["FB"], "DEF"], [["CB"], "DEF"], [["CB"], "DEF"], [["FB"], "DEF"], [["WM"], "CM"], [["CM"], "CM"], [["CM"], "CM"], [["WM"], "CM"], [["ST"], "FWD"], [["ST"], null], [["ST"], "FWD"]];
    expect(first(men).lineup.starters.map(({ playerCode }) => playerCode)).not.toContain(11);
  });
});

// ---- On the server --------------------------------------------------------------------------------

describe("on the server", () => {
  const KEEPER_1 = 901;

  test("S22.10 a classic league's draft greys nobody out for want of a line", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 2, classic: true });
    const { rules: startedWith } = await latestRules(t, leagueId);
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL, CHELSEA]);
      await insertPlayers(ctx, [...Array.from({ length: 40 }, (_, index) => midfielder(index + 1)), ...Array.from({ length: 12 }, (_, index) => ({ ...midfielder(801 + index), positions: ["CB" as const] })), ...Array.from({ length: 8 }, (_, index) => ({ ...midfielder(851 + index), positions: ["ST" as const] })), ...Array.from({ length: 6 }, (_, index) => ({ ...midfielder(KEEPER_1 + index), positions: ["GK" as const] }))]);
      await setLines(ctx);
    });
    // The rules the league was made with, but for a shorter draft: 11 picks, so the last ones come soon.
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { minimum: 11, maximum: 11 } } }));
    const { start, pickAndWait, as } = draftSteps(() => ({ t, leagueId }));
    await start();
    expect(startedWith.classic).toBe(true);
    const greyed = async () => (await (await as(ANN)).query(api.draft.draftPlayers.greyedOut, { leagueId })) as unknown;
    // Ann takes midfielders with every pick: a classic squad may be all midfielders.
    let refused: string | null = null;
    let anns = 0;
    let next = 1;
    for (let pick = 1; pick <= 22 && refused === null; pick += 1) {
      const turn = (await t.run((ctx) => ctx.db.query("draftPicks").collect())).length;
      expect(turn).toBe(pick - 1);
      try {
        await pickAndWait(ANN, next);
        anns += 1;
        next += 1;
      } catch (error) {
        const said = String((error as { data?: unknown }).data ?? error);
        if (/turn|clock/i.test(said)) {
          await pickAndWait(BOB, [901, 902, 801, 802, 803, 804, 31, 32, 33, 851, 852][pick - 1 - anns]);
        } else refused = said;
      }
    }
    console.log(`minimums a classic league starts with: ${JSON.stringify(startedWith.squad.minimumByArea)}; Ann's midfielders before a refusal: ${anns}; refused: ${refused}; greyed out: ${JSON.stringify(await greyed()).slice(0, 300)}`);
    // S22.10: the reference stops a pick only for a full squad, the club limit or no line.
    const refusalAt = (held: number) => ref.pickRefusal({ line: "CM", club: "Arsenal" }, Array.from({ length: held }, () => ({ club: "Arsenal" })), { maxSquad: 11, maxPerClub: null });
    expect(Array.from({ length: 12 }, (_, held) => refusalAt(held))).toEqual([...Array<null>(11).fill(null), "squad full"]);
    expect({ refused, anns, greyed: await greyed() }).toEqual({ refused: null, anns: 11, greyed: [] });
  }, 50_000);

  test("S22.9 the commissioner can save GK up to 2 in a classic league's settings", async () => {
    const { t, leagueId } = await freshLeague({ classic: true, before: (t) => holdGameweeks(t, { next: 9 }) });
    const runner = await actingAs(t, COMMISSIONER);
    const { part } = await runner.query(api.rules.leagueSettings.settings, { leagueId });
    await runner.mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings: { ...part, lineLimits: { ...part.lineLimits!, GK: { minimum: 1, maximum: 2 } } }, revision: await rulesRevision(t, leagueId) });
    expect((await latestRules(t, leagueId)).rules.lineLimits!.GK).toEqual({ minimum: 1, maximum: 2 });
  });

  test("S05.79 the keeper Ann signed for a bench man comes in when she drops her keeper", async () => {
    const w = await waiverLeague();
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, classic: true, squad: { ...rules.squad, minimumByArea: null } }));
    await w.t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", SAKA)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: ["GK"] });
    });
    await w.t.run((ctx) => setLines(ctx));
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
    await w.runWaivers();
    // The new keeper, for the last man on her bench: he joins the end of it, and she touches nothing.
    await w.pickUp(ANN, SAKA, ANNS_FIRST_DROP);
    const annsLineup = () => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, WAIVERS_NEXT));
    expect((await annsLineup()).bench.at(-1)).toBe(SAKA);
    const oldKeeper = FOUR_FOUR_TWO.starters.find(({ area }) => area === "goalkeeper")!.playerCode;
    await w.drop(ANN, oldKeeper);
    const after = await annsLineup();
    const inGoal = after.starters.find(({ area }) => area === "goalkeeper")?.playerCode ?? null;
    const spec = ref.starterLeaves(["GK", "DEF", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "FWD", "FWD"], 0, [...after.bench.filter((code) => code !== SAKA).map((code) => ({ id: String(code), line: "CM" as const })), { id: String(SAKA), line: "GK" }], null, ref.DEFAULT_LIMITS);
    expect({ inGoal, starters: after.starters.length }).toEqual({ inGoal: Number(spec.inSlot), starters: 11 });
  });

  test("DIFFERENCE S05.76 two bids won in one run: Saka, won first but not able to start, sits behind Palmer on Ann's bench", async () => {
    const w = await waiverLeague(false, true);
    await w.t.run((ctx) => setLines(ctx));
    // Three DEF, the fewest, and her fourth first on the bench: Saka, a CM, can't come in for one of the three.
    const back = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "defence");
    const fourth = back[3].playerCode;
    const [cm, ...restOfBench] = FOUR_FOUR_TWO.bench;
    const lineup: Lineup = { starters: FOUR_FOUR_TWO.starters.map((starter) => (starter.playerCode === fourth ? { ...starter, playerCode: cm } : starter)), bench: [fourth, ...restOfBench] };
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(lineup) });
    await w.onWaivers([SAKA, PALMER]);
    await w.claim(ANN, SAKA, back[0].playerCode);
    await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
    await w.runWaivers();
    expect((await w.squadCodes(w.annsTeam)).slice(-2)).toEqual([SAKA, PALMER]);
    const { starters, bench } = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, WAIVERS_NEXT));
    const lineOfBench = (code: number): Line => (code === fourth ? "DEF" : "CM");
    const first = ref.starterLeaves(["GK", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "CM", "FWD", "FWD"], 1, lineup.bench.map((code) => ({ id: String(code), line: lineOfBench(code) })), { id: String(SAKA), line: "CM" }, ref.DEFAULT_LIMITS);
    expect(starters.map(({ playerCode }) => playerCode)).toContain(Number(first.inSlot));
    expect(bench).toEqual(ref.benchManLeaves(first.bench, String(ANNS_FIRST_DROP), String(PALMER)).map(Number));
  });

  test("DIFFERENCE S05.95 #4541 Ann drops a midfielder with an injured man first on her bench: the fit one behind him comes in", async () => {
    const w = await waiverLeague(false, true);
    await w.t.run((ctx) => setLines(ctx));
    // Four CM may be three with any outfield man in, so the first two on her bench both fit.
    const [injured, fit] = FOUR_FOUR_TWO.bench.filter((code) => ![...FOUR_FOUR_TWO.starters].some(({ playerCode }) => playerCode === code));
    await w.t.run(async (ctx) => {
      const player = (await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", injured)).unique())!;
      await ctx.db.patch("players", player._id, { availability: "out", sidelineKind: "injury" });
    });
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
    const dropped = FOUR_FOUR_TWO.starters.findIndex(({ area }) => area === "midfield");
    await w.runWaivers();
    await w.drop(ANN, FOUR_FOUR_TWO.starters[dropped].playerCode);
    const after = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, WAIVERS_NEXT));
    const cameIn = after.starters.map(({ playerCode }) => playerCode).filter((code) => FOUR_FOUR_TWO.bench.includes(code));
    const spec = ref.starterLeaves(["GK", "DEF", "DEF", "DEF", "DEF", "CM", "CM", "CM", "CM", "FWD", "FWD"], 5, [{ id: String(injured), line: "CM", injured: true }, { id: String(fit), line: "CM" }], null, ref.DEFAULT_LIMITS);
    expect(cameIn).toEqual([Number(spec.inSlot)]);
  });

  test("S22.21 S05.69 a man the admin gave a position by hand, with no start or label, and the commissioner put in Ann's squad", async () => {
    const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: 9 }) });
    const NEW = 77;
    await t.run((ctx) => insertPlayers(ctx, [{ ...midfielder(NEW), positions: [] }]));
    await (await actingAs(t, ADMIN)).mutation(api.positions.playerPositions.setPosition, { code: NEW, position: "ST" });
    await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerCode: NEW, teamId: annsTeam });
    const { starters, bench } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, 9));
    expect({ starters: starters.map(({ playerCode }) => playerCode), bench }).toEqual({ starters: [], bench: [NEW] });
  });

  test("S05.49 S22.8 Ann drafts one central midfielder and three wingers: her first eleven is eleven men, and auto-subs leave it so", async () => {
    const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: 9 }) });
    const men: Position[] = ["GK", "FB", "CB", "CB", "FB", "CM", "W", "W", "W", "ST", "ST", "GK", "ST", "CB"];
    await t.run(async (ctx) => {
      await insertPlayers(ctx, men.map((position, index) => ({ ...midfielder(index + 1), positions: [position] })));
      await setLines(ctx);
    });
    const commissioner = await actingAs(t, COMMISSIONER);
    for (const [index] of men.entries()) await commissioner.mutation(api.squads.squads.assign, { leagueId, playerCode: index + 1, teamId: annsTeam });
    const { starters, bench, vacated } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, 9));
    const lines = new Map(men.map((position, index) => [index + 1, lineOfPosition(position)] as const));
    // GK, four DEF, one CM, three AM, two FWD: the squad's first eleven men are a valid eleven.
    expect(ref.lineupStands([...lines.values()].slice(0, 11), ref.DEFAULT_LIMITS)).toBe(true);
    const everyonePlays = new Map([...lines.keys()].map((code) => [code, "played"] as const));
    const subs = autoSubs({ starters, bench }, new Map([...lines.keys()].map((code) => [code, []])), everyonePlays, { ...openLimits(), mode: modeOf(lines, ref.DEFAULT_LIMITS) }, vacated);
    expect({ starting: starters.length, afterAutoSubs: subs.lineup.starters.length, bench: bench.map((code) => `${code} ${men[code - 1]}`) }).toEqual({ starting: 11, afterAutoSubs: 11, bench: ["12 GK", "13 ST", "14 CB"] });
  });

  test("the harness's starts are a day apart", () => expect(times(CENTRE_BACK, 2)).toHaveLength(2));
});
