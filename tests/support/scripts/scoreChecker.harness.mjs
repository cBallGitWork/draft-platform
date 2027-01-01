// The score checker's shared world (tests/scripts/score-checker/): random teams, and what the site's own
// scorer gives them, which the checker (scripts/score-checker/) works out without any of the site's code.

import { autoSubs, gameweekPlay } from "../../../convex/lineup/autoSubs.ts";
import { FIRST_INSTRUCTIONS, keptOrSwitched, SIDES } from "../../../convex/lineup/instructions.ts";
import { NOT_CLASSIC } from "../../../convex/lineup/lineup.ts";
import { ALL_CELLS, AREAS, GOALKEEPER_AREA, positionOfSlot, SLOT_POSITIONS } from "../../../convex/lineup/pitch.ts";
import { FIRST_PRESETS } from "../../../convex/lineup/presets.ts";
import { DEFAULT_ROLES } from "../../../convex/lineup/roles.ts";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring.ts";
import { FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments.ts";
import { scoreTeam } from "../../../convex/scoring/teamPoints.ts";
import { seededRandom } from "../../../convex/table/roundRobin.ts";

/** The site's first set with its roles and team instructions in, as a saved version would hold it. */
export const FULL_SET = { ...FIRST_SCORING_WITH_ROLES, instructions: [...FIRST_INSTRUCTION_SCORING] };

const BACK_THREE_ROLES = ["sweeper", "libero"];
const OPEN_LIMITS = Object.fromEntries(AREAS.map((area) => [area, { minimum: 0, maximum: area === GOALKEEPER_AREA ? 1 : 10 }]));
const TIGHT_LIMITS = { ...OPEN_LIMITS, defence: { minimum: 3, maximum: 5 }, attack: { minimum: 1, maximum: 3 }, midfield: { minimum: 2, maximum: 5 } };

/** Every stat the full set reads that the feed sends, minutes apart. */
const STATS = [
  ...new Set([
    ...FULL_SET.rules.map(({ stat }) => stat),
    ...FULL_SET.roles.flatMap(({ bonus, cost }) => [...bonus.parts, ...cost.parts]).map(({ stat }) => stat),
    ...FULL_SET.instructions.flatMap(({ lines }) => lines.flatMap(({ stats }) => stats)).map(({ stat }) => stat),
    ...FULL_SET.ownStats.flatMap(({ parts }) => parts).map(({ stat }) => stat),
  ]),
].filter((stat) => stat !== "minutes" && !FULL_SET.ownStats.some((own) => own.stat === stat));
const PASSES = ["total_pass", "accurate_pass"];
/** Cards a man gets once: a second yellow, or a straight red. */
const ONCE = ["second_yellow", "red_cards"];
const HALF_TIME = ["clean_sheet_half_time", "goals_conceded_half_time"];

const OUTFIELD_POSITIONS = [...SLOT_POSITIONS.filter((position) => position !== "GK"), "SS"];

const FIRST_CODE_OF_TEAM = 100;
const TIGHT_OR_OPEN = [TIGHT_LIMITS, OPEN_LIMITS];
/** The one gameweek a random league has played. */
export const GAMEWEEK = 17;
const FIXTURES = [1, 2];

/**
 * A random league of `size` teams after one gameweek, the same one every time for a `seed`: `teams` as
 * `bySite` takes them, and the rows a deployment would hold of it (`rowsOf`). Men leave and join after the
 * lineup is saved, some have a double gameweek, and one match may be abandoned.
 */
export function randomLeague(seed, size = 10) {
  const random = seededRandom(String(seed));
  const pick = (items) => items[Math.floor(random() * items.length)];
  const upTo = (most) => Math.floor(random() * (most + 1));
  const limits = pick(TIGHT_OR_OPEN);
  const doubleGameweek = random() < 0.7 ? "bothMatches" : "bestMatch";

  function match(fixtureCode, chance) {
    if (random() > chance) return { fixtureCode, played: false, started: false, stats: {} };
    const started = random() < 0.8;
    const stats = { minutes: 1 + upTo(89) };
    for (const stat of [...STATS, ...ONCE]) {
      if (random() > 0.35 || (!started && HALF_TIME.includes(stat))) continue;
      stats[stat] = ONCE.includes(stat) ? 1 : upTo(PASSES.includes(stat) ? 70 : 5);
    }
    // A share is never more than its total.
    for (const { parts: [total, share] } of FULL_SET.ownStats) stats[total.stat] = Math.max(stats[total.stat] ?? 0, stats[share.stat] ?? 0);
    return { fixtureCode, played: true, started, stats };
  }

  function team(_, number) {
    const { cells, name, backLine } = pick(FIRST_PRESETS);
    const men = new Map();
    const records = new Map();
    const stars = new Map();
    let code = number * FIRST_CODE_OF_TEAM;
    const signed = (positions, chance) => {
      code++;
      men.set(code, { positions });
      records.set(code, random() < 0.15 ? FIXTURES.map((fixture) => match(fixture, chance)) : [match(FIXTURES[0], chance)]);
      stars.set(
        code,
        SLOT_POSITIONS.flatMap((position) => {
          const { area } = ALL_CELLS.find((cell) => positionOfSlot(cell) === position);
          return DEFAULT_ROLES[position].map(({ key }) => ({ area, role: key, stars: random() < 0.1 ? "?" : upTo(10) / 2 }));
        }),
      );
      return code;
    };
    const slots = cells.map((cell) => {
      const position = positionOfSlot(cell);
      const role = pick(DEFAULT_ROLES[position].filter(({ key }) => !BACK_THREE_ROLES.includes(key))).key;
      // Some stand out of position (spec/06 S06.20), anywhere but defence and goal.
      const strays = !["goalkeeper", "defence"].includes(cell.area) && random() < 0.15;
      const playerCode = signed([strays ? pick(OUTFIELD_POSITIONS) : position], 0.75);
      if (random() < 0.03) men.delete(playerCode);
      return { ...cell, playerCode, ...(random() < 0.5 && { role }) };
    });
    const bench = Array.from({ length: 4 + upTo(5) }, () => {
      if (random() < 0.05) return signed([], 0.8);
      const second = random() < 0.3 ? [pick(SLOT_POSITIONS.filter((position) => position !== "GK"))] : [];
      return signed([pick([...SLOT_POSITIONS, "SS"]), ...second], 0.8);
    });
    const picked = random() < 0.4 ? undefined : Object.fromEntries(SIDES.map((side) => [side, pick(FIRST_INSTRUCTIONS.filter((each) => each.side === side)).key]));
    const instructions = Object.values(keptOrSwitched(picked, cells, FIRST_PRESETS, FIRST_INSTRUCTIONS).pair);
    return {
      team: { slots, bench, men, stars, limits, instructions, backLine: backLine ?? null },
      outOfPosition: true,
      picked,
      joined: random() < 0.2 ? 1 : 0,
      formation: name,
      records,
      set: FULL_SET,
      doubleGameweek,
    };
  }
  return Array.from({ length: size }, team);
}

/** The league's rows as a deployment holds them, each team's saved score what `score` gives it. */
export function rowsOf(teams, score = (each) => bySite(each).total) {
  const { team: { limits }, doubleGameweek, set } = teams[0];
  const idOf = (number) => `team${number}`;
  return {
    league: {
      teams: teams.map((_, number) => ({ _id: idOf(number), name: `Team ${number + 1}` })),
      leagueRules: [{ _creationTime: 1, fromGameweek: 1, rules: { presets: FIRST_PRESETS, areaLimits: limits, doubleGameweek, format: "headToHead", tieBreaks: ["pointsFor"] } }],
      siteScoring: [{ kind: "patch", takesEffectAt: 0, scoring: set }],
      lineups: teams.map(({ team, picked, joined }, number) => ({
        teamId: idOf(number),
        fromGameweek: GAMEWEEK,
        starters: team.slots,
        bench: team.bench.slice(0, team.bench.length - joined),
        ...(picked && { instructions: picked }),
      })),
      abandonedMatches: [],
      pointsOverrides: [],
      teamOverrides: [],
    },
    week: {
      gameweek: GAMEWEEK,
      deadlineStars: teams.map(({ team, outOfPosition }, number) => ({
        teamId: idOf(number),
        ...(outOfPosition && { outOfPosition }),
        players: [...team.men].map(([playerCode, man]) => ({ playerCode, ...man })),
        bench: team.bench.map((playerCode) => ({ playerCode, stars: team.stars.get(playerCode) })),
      })),
      matches: FIXTURES.map((code) => ({ code })),
      records: teams.flatMap(({ records }) => [...records].flatMap(([playerCode, matches]) => matches.map((match) => ({ playerCode, ...match })))),
      finalScores: teams.map((each, number) => ({ teamId: idOf(number), points: score(each), fixtureCodes: FIXTURES })),
      start: { firstKickoff: Date.UTC(2026, 11, 26, 15), finalAt: Date.UTC(2026, 11, 28) },
    },
  };
}

/** What the site's own auto-subs and scorer give a team: its total, and each man who counts. */
export function bySite({ team, outOfPosition, formation = "", records, set, doubleGameweek }) {
  const starters = team.slots.filter(({ playerCode }) => team.men.has(playerCode));
  const vacated = team.slots.filter(({ playerCode }) => !team.men.has(playerCode));
  const lineup = { starters, bench: team.bench };
  const codes = [...starters.map(({ playerCode }) => playerCode), ...team.bench];
  const recordsOf = (code) => records.get(code) ?? [];
  const plays = new Map(codes.map((code) => [code, gameweekPlay(recordsOf(code).map(({ stats }) => ({ finished: true, minutes: stats.minutes ?? 0, postponed: false })))]));
  const positions = new Map(codes.map((code) => [code, team.men.get(code).positions]));
  const subs = autoSubs(lineup, positions, plays, { areaLimits: team.limits, mode: NOT_CLASSIC }, vacated, (code) => team.stars.get(code) ?? [], outOfPosition);
  const scored = scoreTeam({
    lineup,
    matches: new Map(codes.map((code) => [code, recordsOf(code).map(({ stats }) => ({ record: stats, final: true }))])),
    set,
    doubleGameweekRule: doubleGameweek,
    substitutions: subs.substitutions.map(({ off, on, area, lane }) => ({
      off: team.men.has(off) ? off : null,
      on,
      cell: { area, lane },
      role: subs.lineup.starters.find(({ playerCode }) => playerCode === on)?.role,
    })),
    positionless: subs.positionless,
    ...(outOfPosition && { positions }),
    benchCells: new Map(team.bench.map((code) => [code, ALL_CELLS[0]])),
    team: { instructions: team.instructions, backLine: team.backLine && { formation, scoring: team.backLine } },
  });
  return { total: scored.total, subs: subs.substitutions.length };
}
