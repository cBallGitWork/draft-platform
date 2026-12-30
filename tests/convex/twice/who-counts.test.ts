// From a saved line-up to a team's total, worked out twice: by the site (teamInGameweek, which runs
// gameweekPlay, autoSubs and scoreTeam; signedIn.ts's hand-overs; roundStarts.ts's windows), and by a
// version written afresh from the spec by someone who never saw the code (draft-who-counts.ts).
// Seeded, so every run gives the same cases. What a man earns in a match is the site's scoreMatch in
// both: player-points.test.ts compares that.
//
// Left out of the random cases, as the questions are with Craig:
// - where a sub who can't play the empty slot comes on: his own position (S05.89) or the gap nearest
//   the slot, as the site has it. A gameweek is set aside at the first sub the two put in different
//   positions, as every sub after him follows from it; both answers are in the smallest cases.
// Set aside by name, each a fault whose smallest case below fails until it is put right:
// POSTPONED_BEST (issue 4575), ZERO_BY_HAND, SIGNED_ON_THE_BENCH and AFTER_ONE_THURSDAY. Injured subs
// (S05.95, issue 4541) have only a smallest case, as the site's swap isn't told who is injured yet.

import { describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import type { HeldMatch } from "../../../convex/gameweekScorer/heldMatches";
import { isMatchFinal, isPostponed } from "../../../convex/gameweekScorer/heldMatches";
import { teamInGameweek, type GameweekInputs, type LeagueReads } from "../../../convex/gameweekScorer/teamGameweek";
import { windowGameweek, windowOpenings } from "../../../convex/gameweeks/roundStarts";
import { lineupInGameweek, type HeldLineup } from "../../../convex/lineup/lineups";
import { lineupModeOf, type RulesInMode } from "../../../convex/lineup/lineup";
import { ALL_CELLS, AREAS, areasOf, byPitchOrder, cellsOf, heldCell, LANES, playsCell, type Area, type Cell } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS, TWO_AT_THE_BACK } from "../../../convex/lineup/presets";
import { DEFAULT_ROLES, everyRoleOf, roleIn, rolesFor } from "../../../convex/lineup/roles";
import type { Position } from "../../../convex/positions/positionTables";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS, FIRST_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch, type TeamScoring } from "../../../convex/scoring/scoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS } from "../../../convex/shared/time";
import type { Line } from "../../../convex/shared/lineNames";
import { withDropIn, withSigningsIn, withTradeIn } from "../../../convex/shared/signedIn";
import type { RoleStars } from "../../../convex/shared/starsShape";
import type { LineupPlayer } from "../../../convex/stars/deadlineStars";
import { statsIfWhole } from "../../../convex/stats/matchRecords";
import { seededRandom } from "../../support/seededDraw";
import { GAMEWEEK, LEAGUE_KICKOFF, readTable, scoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch, MOVED_IN, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL } from "../../support/convex/matchStats.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { BENCH_POSITION, FOUR_FOUR_TWO, sent, SQUAD, STARTER_POSITIONS } from "../../support/convex/lineupSquad.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { NEXT, SAKA, waiverLeague } from "../../support/convex/waivers.harness";
import * as ref from "../../support/twice/draft-who-counts";

const SEED = 20261229;
const GAMEWEEKS = 6000;
const HANDOVERS = 6000;
const SCHEDULES = 3000;

const SET: StoredScoringSet = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], roles: [...FIRST_ROLES], instructions: [...FIRST_INSTRUCTION_SCORING] };

type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;
function shuffled<Item>(draw: Draw, items: readonly Item[]): Item[] {
  const left = [...items];
  return items.map(() => left.splice(draw.between(0, left.length - 1), 1)[0]);
}

// --- The two versions' words --------------------------------------------------------------------

const POSITIONS: Position[] = ["GK", "CB", "FB", "WB", "CDM", "CM", "WM", "CAM", "W", "SS", "ST"];
const OUTFIELD = POSITIONS.filter((position) => position !== "GK");
const toRef = (position: Position): ref.Position => (position === "CDM" ? "DM" : position === "CAM" ? "AM" : position);
const fromRef = (position: ref.Position): Exclude<Position, "SS"> => (position === "DM" ? "CDM" : position === "AM" ? "CAM" : position) as Exclude<Position, "SS">;
const LINE_OF: Record<Position, Line> = { GK: "GK", CB: "DEF", FB: "DEF", WB: "DEF", CDM: "CM", CM: "CM", WM: "CM", CAM: "AM", W: "AM", ST: "FWD", SS: "FWD" };

/** A role's name as the reference has it, from its key: both lists run in spec/05 S05.35's order. */
const REF_ROLE = new Map(Object.entries(DEFAULT_ROLES).flatMap(([position, roles]) => roles.map((role, index) => [role.key, ref.ROLES[toRef(position as Position) as keyof typeof ref.ROLES][index]] as const)));
const keyOf = (position: ref.Position, name: string) => DEFAULT_ROLES[fromRef(position)][ref.ROLES[position as keyof typeof ref.ROLES].indexOf(name)].key;
const cellOfPosition = (position: ref.Position, area: Area): Cell => ({ area, lane: LANES.find((lane) => ref.slotPosition(area, lane) === position)! });

test("both list the same roles, slot by slot, in the same order", () => {
  for (const [position, roles] of Object.entries(DEFAULT_ROLES)) {
    expect(roles.map(({ name }) => name.toLowerCase().split(/[ -]/)[0])).toEqual(ref.ROLES[toRef(position as Position) as keyof typeof ref.ROLES].map((name) => name.split(/[ -]/)[0]));
  }
});

test("both let the same positions stand in the same cells, and price each cell as the same position", () => {
  for (const position of POSITIONS) for (const cell of ALL_CELLS) expect([position, cell, ref.canPlaySlot([toRef(position)], cell.area, cell.lane)]).toEqual([position, cell, playsCell([position], cell)]);
});

// --- A gameweek made up, and the two versions' inputs from it -----------------------------------

type State = "locked" | "fullTime" | "live" | "toCome" | "abandoned" | "awarded" | "postponed";
/** Marked abandoned or called awarded: never played (S05.6, S05.70). */
const neverPlayed = (state: State) => state === "abandoned" || state === "awarded";
interface Match { code: number; clubs: [number, number]; state: State }
interface Man { code: number; club: number | null; positions: Position[]; line: Line | null; stars: RoleStars[] }
interface Gameweek {
  classic: boolean;
  rules: LeagueRules;
  men: Map<number, Man>;
  starters: (Cell & { playerCode: number; role?: string })[];
  vacated: number[];
  bench: number[];
  matches: Match[];
  records: Map<string, { played: boolean; arrived: boolean; stats: Record<string, number> }>;
  overrides: Map<string, number>;
  /** Men the sheets say played whose minutes the admin set to 0 (S07.17). */
  noMinutesByHand: Set<string>;
  instructions: { attacking: string; defensive: string };
}

function starsOf(draw: Draw, positions: readonly Position[]): RoleStars[] {
  if (chance(draw, 0.15)) return [];
  return areasOf(positions).flatMap((area) =>
    cellsOf(area, ["left", "centre"]).flatMap((cell) => (playsCell(positions, cell) ? everyRoleOf(cell) : []).map(({ key }) => ({ area, role: key, stars: draw.between(1, 10) / 2 }))),
  ).filter((rating, index, all) => all.findIndex((other) => other.role === rating.role && other.area === rating.area) === index);
}

function limitsAround<Key extends string>(draw: Draw, counts: Record<Key, number>): Record<Key, { minimum: number; maximum: number }> {
  return Object.fromEntries((Object.entries(counts) as [Key, number][]).map(([key, count]) => [key, { minimum: Math.max(0, count - draw.between(0, 2)), maximum: Math.min(11, count + draw.between(0, 2)) }])) as never;
}

function made(draw: Draw, classic: boolean, withPostponed: boolean): Gameweek {
  const presets = FIRST_RULES.presets;
  const shape = draw.oneOf(presets);
  const men = new Map<number, Man>();
  const clubs = [...Array(20).keys()].map((index) => index + 1);
  const addMan = (code: number, positions: Position[]): number => {
    const line = positions.length === 0 ? null : LINE_OF[draw.oneOf(positions)];
    men.set(code, { code, club: chance(draw, 0.015) ? null : draw.oneOf(clubs), positions, line, stars: starsOf(draw, positions) });
    return code;
  };
  const some = (first: Position): Position[] => [...new Set([first, ...(first === "GK" || chance(draw, 0.55) ? [] : [draw.oneOf(OUTFIELD)]), ...(first !== "GK" && chance(draw, 0.1) ? [draw.oneOf(OUTFIELD)] : [])])];
  const cells = [...shape.cells].sort(byPitchOrder);
  const classicLines: Line[] = [];
  if (classic) {
    const [def, am, fwd] = [draw.between(3, 5), draw.between(0, 3), draw.between(1, 3)];
    const cm = Math.max(1, Math.min(5, 10 - def - am - fwd));
    classicLines.push("GK", ...Array<Line>(def).fill("DEF"), ...Array<Line>(cm).fill("CM"), ...Array<Line>(am).fill("AM"), ...Array<Line>(fwd).fill("FWD"));
    while (classicLines.length < 11) classicLines.push("AM");
    classicLines.length = 11;
  }
  const starters = cells.map((cell, index) => {
    const positions = classic ? [draw.oneOf(POSITIONS.filter((position) => LINE_OF[position] === classicLines[index]))] : some(draw.oneOf(POSITIONS.filter((position) => playsCell([position], cell))));
    const playerCode = addMan(index + 1, positions);
    if (classic) return { playerCode, ...cell };
    const role = draw.oneOf(rolesFor(cell, cells, positions)).key;
    return { playerCode, ...cell, ...(role === everyRoleOf(cell)[0].key && chance(draw, 0.5) ? {} : { role }) };
  });
  const benchSize = draw.between(0, 9);
  const bench = [...Array(benchSize).keys()].map((index) => addMan(101 + index, chance(draw, 0.05) ? [] : chance(draw, 0.18) ? ["GK"] : some(draw.oneOf(OUTFIELD))));
  // One who lost his only position before the deadline (S05.71), and one who lost the one he stood by (S06.7).
  for (const { playerCode } of starters) {
    const man = men.get(playerCode)!;
    if (chance(draw, 0.015)) Object.assign(man, { positions: [], line: null });
  }
  const vacated = starters.map(({ playerCode }) => playerCode).filter(() => chance(draw, 0.03));

  // Every club once, then some matches moved out and some moved in (S05.22).
  const order = shuffled(draw, clubs);
  const allOver = chance(draw, 0.6);
  const state = (): State => {
    if (chance(draw, 0.05)) return draw.oneOf(["abandoned", "awarded"] as const);
    if (withPostponed && chance(draw, 0.04)) return "postponed";
    return allOver ? "locked" : draw.oneOf<State>(["locked", "locked", "fullTime", "live", "toCome"]);
  };
  const matches: Match[] = [...Array(10).keys()].map((index) => ({ code: 1000 + index, clubs: [order[2 * index], order[2 * index + 1]] as [number, number], state: state() })).filter(() => !chance(draw, 0.08));
  while (chance(draw, 0.5)) {
    const [home, away] = shuffled(draw, clubs);
    matches.push({ code: 1100 + matches.length, clubs: [home, away], state: state() });
  }
  const records: Gameweek["records"] = new Map();
  const overrides = new Map<string, number>();
  const noMinutesByHand = new Set<string>();
  for (const man of men.values()) {
    // A keeper sits out more often, so a side short of one comes up.
    const idle = draw.oneOf([0.15, 0.3, 0.6]);
    for (const match of matches) {
      if (man.club === null || !match.clubs.includes(man.club) || !["locked", "fullTime", "live"].includes(match.state)) continue;
      if (chance(draw, 0.1)) continue;
      const played = !chance(draw, idle);
      const minutes = played ? draw.oneOf([1, 12, 59, 60, 75, 90, 90, 90]) : 0;
      const started = minutes > 30;
      const stats: Record<string, number> = played
        ? {
            minutes, goals_scored: chance(draw, 0.15) ? 1 : 0, assists: chance(draw, 0.15) ? 1 : 0, yellow_cards: chance(draw, 0.2) ? 1 : 0, red_cards: chance(draw, 0.04) ? 1 : 0,
            clean_sheets: minutes >= 60 && chance(draw, 0.4) ? 1 : 0, goals_conceded: draw.between(0, 3), saves: draw.between(0, 4), accurate_pass: draw.between(0, 60), won_tackle: draw.between(0, 5),
            total_clearance: draw.between(0, 8), total_att_assist: draw.between(0, 4), won_contest: draw.between(0, 5), ball_recovery: draw.between(0, 8), aerial_won: draw.between(0, 6),
            ...(started && { clean_sheet_half_time: chance(draw, 0.5) ? 1 : 0, goals_conceded_half_time: draw.between(0, 2) }),
          }
        : {};
      const arrived = !played || !(match.state === "live" && chance(draw, 0.1));
      records.set(`${match.code}/${man.code}`, { played, arrived, stats: arrived ? stats : {} });
      if (played && arrived && chance(draw, 0.02)) {
        records.set(`${match.code}/${man.code}`, { played, arrived, stats: { ...stats, minutes: 0 } });
        noMinutesByHand.add(`${match.code}/${man.code}`);
      }
      else if (played && chance(draw, 0.02)) overrides.set(`${match.code}/${man.code}`, draw.between(-3, 15));
    }
  }

  const count = <Key extends string>(keys: readonly Key[], of: readonly Key[]) => Object.fromEntries(keys.map((key) => [key, of.filter((each) => each === key).length])) as Record<Key, number>;
  const areaLimits = chance(draw, 0.4) ? FIRST_RULES.areaLimits : { ...limitsAround(draw, count(AREAS, cells.map(({ area }) => area))), goalkeeper: { minimum: 1, maximum: chance(draw, 0.05) ? 2 : 1 } };
  const lineLimits = chance(draw, 0.6) ? undefined : { ...limitsAround(draw, count(["GK", "DEF", "CM", "AM", "FWD"] as const, classicLines)), GK: { minimum: 1, maximum: 1 } };
  const back = cells.filter(({ area }) => area === "defence").length;
  return {
    classic,
    rules: { ...FIRST_RULES, areaLimits, doubleGameweek: draw.oneOf(["bothMatches", "bestMatch"] as const), ...(classic && { classic: true, ...(lineLimits && { lineLimits }) }) },
    men, starters, vacated, bench, matches, records, overrides, noMinutesByHand,
    instructions: {
      attacking: back === 2 ? "gungHo" : draw.oneOf(["playOutFromTheBack", "shootOnSight"]),
      defensive: back === 5 ? "parkTheBus" : draw.oneOf(["keepItTightEarly", "getStuckIn", "clearIt"]),
    },
  };
}

const TEAM = "team" as Id<"teams">;

/** The site's answer: the gameweek scored through teamInGameweek, the one the table, the matchup and
 *  the Squad tab all read. */
async function site(week: Gameweek) {
  const { rules, men } = week;
  const held: HeldMatch[] = week.matches.map((match) => ({
    fixture: { code: match.code, homeClubCode: match.clubs[0], awayClubCode: match.clubs[1], kickoff: match.state === "postponed" ? null : 1, gameweek: 1 } as Doc<"fixtures">,
    // An abandoned match, or one called awarded, is held locked with no records (abandonedMatches.ts, markUnplayed).
    status: match.state === "locked" || neverPlayed(match.state) ? ({ state: "locked" } as Doc<"matchStatsStatus">) : match.state === "fullTime" ? ({ state: "provisional" } as unknown as Doc<"matchStatsStatus">) : null,
    records: new Map([...men.keys()].flatMap((code) => {
      const record = week.records.get(`${match.code}/${code}`);
      return record === undefined ? [] : [[code, { playerCode: code, fixtureCode: match.code, clubCode: men.get(code)!.club, ...record } as unknown as Doc<"playerMatchStats">]];
    })),
    abandoned: neverPlayed(match.state),
    noMinutesByHand: new Set([...men.keys()].filter((code) => week.noMinutesByHand.has(`${match.code}/${code}`))),
    overrides: new Map([...men.keys()].flatMap((code) => (week.overrides.has(`${match.code}/${code}`) ? [[code, week.overrides.get(`${match.code}/${code}`)!]] : []))),
  }));
  const gone = (code: number) => week.vacated.includes(code);
  const lineup: HeldLineup = {
    fromGameweek: 1, starters: week.starters.filter(({ playerCode }) => !gone(playerCode)), vacated: week.starters.filter(({ playerCode }) => gone(playerCode)),
    bench: week.bench, leftSquad: week.vacated, joinedBench: [], ...(!week.classic && { instructions: week.instructions }),
  };
  const then = (man: Man): LineupPlayer => ({ clubCode: man.club, positions: man.positions, line: man.line });
  // Since the deadline everyone has changed position, line and club: none of it may count (S06, S22.6).
  const now: LineupPlayer = { clubCode: 99, positions: ["ST"], line: "FWD" };
  const inputs: GameweekInputs = {
    set: week.classic ? CLASSIC_SCORING : SET, rules, matches: held, lineups: new Map([[TEAM, lineup]]), teamOverrides: new Map(),
    kept: new Map([[TEAM, {
      stars: new Map(week.bench.map((code) => [code, men.get(code)!.stars])),
      players: new Map([...men.values()].map((man) => { const { line, ...rest } = then(man); return [man.code, { ...rest, ...(week.classic && line !== null && { line }) }]; })),
    }]]),
  };
  const reads = { player: () => Promise.resolve(now) } as unknown as LeagueReads;
  const scored = await teamInGameweek(reads, inputs, TEAM);
  const slots = new Map([...scored.team.starters, ...scored.team.bench].map((slot) => [slot.playerCode, slot]));
  const eleven = week.starters.map(({ playerCode }) => {
    const sub = scored.autoSubs.substitutions.find(({ off }) => off === playerCode);
    const empty = scored.autoSubs.unfilled.includes(playerCode);
    const slot = slots.get(sub?.on ?? playerCode);
    return { starter: gone(playerCode) ? null : playerCode, counts: empty ? null : (sub?.on ?? playerCode), slot };
  });
  const dated = held.filter((match) => !isPostponed(match));
  return { scored, eleven, total: scored.team.total, final: dated.length > 0 && dated.every(isMatchFinal) && !scored.team.provisional };
}

/** The reference's inputs from the same gameweek. */
function refInputs(week: Gameweek) {
  const { rules } = week;
  const limits = <Key extends string>(of: Record<Key, { minimum: number; maximum: number }>) => Object.fromEntries(Object.entries<{ minimum: number; maximum: number }>(of).map(([key, { minimum, maximum }]) => [key, { min: minimum, max: maximum }])) as ref.Limits<Key>;
  // One who left the squad since is filled "as if he hadn't played" (spec/05 Auto-subs): himself, on no
  // match, so in a classic league his line still holds his place.
  const gone = (code: number) => code;
  const lineup: ref.Lineup = week.classic
    ? { mode: "classic", eleven: week.starters.map(({ playerCode }) => gone(playerCode)), bench: week.bench, limits: rules.lineLimits === undefined ? ref.CLASSIC_LIMITS : limits(rules.lineLimits) }
    : { mode: "tactics", slots: week.starters.map(({ playerCode, area, lane, role }) => ({ playerId: gone(playerCode), area, lane, role: REF_ROLE.get(roleIn({ area, lane }, role).key)! })), bench: week.bench, limits: limits(rules.areaLimits) };
  const men: ref.Man[] = [...week.men.values()].map((man) => ({
    playerId: man.code, positions: man.positions.map(toRef), line: man.line, inData: man.club !== null,
    stars: man.stars.map(({ area, role, stars }) => ({ area, role: REF_ROLE.get(role)!, stars: typeof stars === "number" ? stars : null })),
    outings: week.vacated.includes(man.code) ? [] : week.matches
      .filter((match) => !neverPlayed(match.state) && match.state !== "postponed" && man.club !== null && match.clubs.includes(man.club))
      .map((match) => {
        const record = week.records.get(`${match.code}/${man.code}`);
        // One the sheets say played counts as playing before his figures come, his points there not yet known (S07.4, S14).
        return { fixtureId: match.code, state: match.state as ref.MatchState, minutes: record === undefined || !record.played ? 0 : (record.stats.minutes ?? null) };
      }),
  }));
  const price: ref.Price = (playerId, fixtureId, { place, twoAtTheBack }) => {
    const override = week.overrides.get(`${fixtureId}/${playerId}`);
    if (override !== undefined) return override;
    const record = week.records.get(`${fixtureId}/${playerId}`);
    if (record === undefined) return 0;
    const stats = statsIfWhole(record as never);
    if (stats === null) return null;
    if (place.mode === "classic") return scoreMatch(stats, CLASSIC_SCORING, place.line).total ?? 0;
    const team: TeamScoring = { instructions: [week.instructions.attacking, week.instructions.defensive], backLine: twoAtTheBack ? { formation: "two", scoring: TWO_AT_THE_BACK } : null };
    return scoreMatch(stats, SET, cellOfPosition(place.position, place.area), keyOf(place.position, place.role!), team).total ?? 0;
  };
  return { lineup, men, price };
}

type Tally = Map<string, { count: number; example?: string }>;
function add(tally: Tally, key: string, example?: string) {
  const held = tally.get(key) ?? { count: 0 };
  held.count += 1;
  // The shortest is the easiest to read.
  if (example !== undefined && (held.example === undefined || example.length < held.example.length)) held.example = example;
  tally.set(key, held);
}

const told = (week: Gameweek) => {
  const { men } = week;
  const his = (code: number) => {
    const man = men.get(code)!;
    const plays = week.matches.filter((match) => man.club !== null && match.clubs.includes(man.club)).map((match) => `${match.state}:${week.records.get(`${match.code}/${code}`)?.stats.minutes ?? 0}`);
    return `${code}(${week.classic ? man.line : man.positions.join("+")};${man.club === null ? "lost" : plays.join(",")})`;
  };
  return `${week.starters.map((starter) => `${starter.area}/${starter.lane} ${his(starter.playerCode)}${week.vacated.includes(starter.playerCode) ? " LEFT" : ""}`).join(" | ")} || bench ${week.bench.map(his).join(" ")} || limits ${JSON.stringify(week.classic ? week.rules.lineLimits : week.rules.areaLimits)}`;
};

/** Issue 4575: a best-match league takes a postponed match's 0 over a man's minus score (S05.4, S03.14). */
const POSTPONED_BEST = "best match, a postponed match's 0 over his minus score";
/** A starter the admin set to 0 minutes, whom nobody can replace, still scores his other stats; his
 *  slot should score nothing (spec/05 Auto-subs). */
const ZERO_BY_HAND = "a slot nobody could fill scores the rest of the stats of a man set to 0 minutes";

/** A man signed for a starter whose slot he can't play is passed over when the bench is tried for it, so
 *  the slot stays empty though he is on that bench and could come on in his own area (S05.76, S05.78). */
const SIGNED_ON_THE_BENCH = "the slot left empty though the man who came in could come on in his own area";

/** The site keeps only each round's first kickoff, and takes one less than a day before the next week's
 *  Friday to reach into it; one played on that Thursday alone doesn't (S05.72, S05.73). */
const AFTER_ONE_THURSDAY = "the week after a round first scheduled for one Thursday alone";

/** One gameweek both ways: what differs, under a short name for each kind. */
async function compareWeek(week: Gameweek, tally: Tally, differences: Tally) {
  const theirs = await site(week);
  const { lineup, men, price } = refInputs(week);
  const rule = week.rules.doubleGameweek === "bothMatches" ? "both" : "best";
  let outcome: ref.Outcome;
  try {
    outcome = ref.whoCounts(lineup, men);
  } catch (error) {
    add(tally, `who: ${(error as Error).message}`);
    return;
  }
  add(tally, "compared who counts");
  if (outcome.eleven.some(({ cameOn }) => cameOn)) add(tally, "with a sub");
  if (outcome.eleven.some(({ counts }) => counts === null)) add(tally, "with an empty slot");
  // With Craig (see the top): the first sub the two put in different positions, neither in the empty slot.
  for (const [index, { counts, place, cameOn }] of outcome.eleven.entries()) {
    const { counts: his, slot } = theirs.eleven[index];
    if (counts !== his) break;
    if (!cameOn || slot === undefined || place?.mode !== "tactics") continue;
    const empty = week.starters[index];
    const inTheSlot = [slot.cell, { area: place.area, lane: slot.cell.lane }].some(({ area, lane }) => area === empty.area && lane === empty.lane);
    if (!inTheSlot && (slot.cell.area !== place.area || ref.slotPosition(slot.cell.area, slot.cell.lane) !== place.position)) { add(tally, "with Craig: a sub's own position, or the nearest gap"); return; }
  }
  const who = (one: { counts: number | null }[]) => one.map(({ counts }) => counts);
  const says = `site ${who(theirs.eleven)} spec ${who(outcome.eleven)} :: ${told(week)}`;
  if (JSON.stringify(who(theirs.eleven)) !== JSON.stringify(who(outcome.eleven))) {
    add(differences, "who counts", says);
    return;
  }
  for (const [index, { counts, place, cameOn }] of outcome.eleven.entries()) {
    const slot = theirs.eleven[index].slot;
    if (counts === null || place === null) {
      if (slot === undefined || !slot.counts || (slot.points ?? 0) === 0) continue;
      const byHand = week.matches.some((match) => week.noMinutesByHand.has(`${match.code}/${week.starters[index].playerCode}`));
      add(differences, byHand ? ZERO_BY_HAND : "an empty slot scores", says);
      continue;
    }
    if (slot === undefined || !slot.counts) { add(differences, "a man who counts isn't counted", says); continue; }
    if (place.mode === "classic") { if (slot.line !== place.line) add(differences, "the line he's priced by", says); continue; }
    if (slot.cell.area !== place.area) { add(differences, `a sub's area: ${week.men.get(counts)!.positions.join("+")} site ${slot.cell.area} spec ${place.area}`, says); return; }
    if (ref.slotPosition(slot.cell.area, slot.cell.lane) !== place.position) { add(differences, `a sub's position (${cameOn})`, says); return; }
    if (place.role !== null && slot.role !== keyOf(place.position, place.role)) { add(differences, "his role", `${counts}: site ${slot.role} spec ${place.role} ${says}`); return; }
  }
  const benchLeft = theirs.scored.team.bench.filter(({ counts }) => !counts).map(({ playerCode }) => playerCode);
  if (JSON.stringify(benchLeft) !== JSON.stringify(outcome.benchLeft)) add(differences, "who is left on the bench", says);
  // S05.54: final once every match that counts has locked.
  const counting = week.matches.filter(({ state }) => state !== "postponed" && !neverPlayed(state));
  if (counting.length > 0 && counting.every(({ state }) => state === "locked") !== theirs.final) add(differences, "whether it is final", `site ${theirs.final} ${says}`);
  try {
    const { total, points } = ref.teamTotal(lineup, men, rule, price);
    add(tally, "compared totals");
    const ours = theirs.eleven.map(({ slot }) => (slot?.counts ? (slot.points ?? 0) : 0));
    const said = `site ${theirs.total} spec ${total} by man ${points} v ${ours} ${week.rules.doubleGameweek} ${says}`;
    let [siteTotal, apart] = [theirs.total, false];
    for (const [index, { counts }] of outcome.eleven.entries()) {
      if (ours[index] === points![index]) continue;
      siteTotal += points![index] - ours[index];
      if (counts === null) continue; // An empty slot that scores is named above.
      const club = week.men.get(counts)!.club;
      const postponed = rule === "best" && ours[index] === 0 && points![index] < 0 && week.matches.some(({ state, clubs }) => state === "postponed" && club !== null && clubs.includes(club));
      if (!postponed) apart = true;
      add(differences, postponed ? POSTPONED_BEST : "a man's points", said);
    }
    if (!apart && Math.abs(siteTotal - total) > 0.01) add(differences, "the total", said);
  } catch (error) {
    if (!(error as Error).message.startsWith("silent")) throw error;
    add(tally, `total: ${(error as Error).message}`);
  }
}

const print = (what: string, tally: Tally) => console.log(`${what}\n${[...tally].toSorted(([, one], [, other]) => other.count - one.count).map(([key, { count, example }]) => `  ${count} × ${key}${example === undefined ? "" : `\n      ${example}`}`).join("\n")}`);

describe("a team's gameweek, both ways", () => {
  test.each([["ordinary", false, false], ["ordinary, a postponed match held", false, true], ["classic", true, false]] as const)("%s leagues: who counts, where, on what role, the total and whether it is final", { timeout: 60_000 }, async (_name, classic, withPostponed) => {
    const draw = seededRandom(SEED + (classic ? 1 : 0));
    const [tally, differences]: Tally[] = [new Map(), new Map()];
    for (let run = 0; run < GAMEWEEKS; run++) await compareWeek(made(draw, classic, withPostponed), tally, differences);
    print(`${_name} covered`, tally);
    print(`${_name} DIFFERENCES`, differences);
    expect([...differences.keys()].filter((kind) => kind !== POSTPONED_BEST && kind !== ZERO_BY_HAND)).toEqual([]);
  });
});

// --- When a gameweek runs ------------------------------------------------------------------------

describe("which gameweek a match counts in", () => {
  test("the site's windows against the spec's, over made-up seasons across both clock changes", () => {
    const draw = seededRandom(SEED + 2);
    const [tally, differences]: Tally[] = [new Map(), new Map()];
    const HOUR = 3_600_000;
    for (let run = 0; run < SCHEDULES; run++) {
      // A season's rounds, each its first and last kickoff as first scheduled, in UK summer or winter time.
      const rounds: { first: number; last: number }[] = [];
      const DAY = 86_400_000;
      const kick = (day: number) => day + draw.oneOf([11.5, 14, 16.5, 19]) * HOUR;
      let friday = Date.UTC(2026, 7, 21) + 7 * DAY * draw.between(0, 34);
      const round = (from: number, to: number) => { const first = kick(from); rounds.push({ first, last: Math.max(first, kick(to)) }); };
      let afterChristmas = false;
      for (let index = 0; index < 5; index++) {
        // Friday or Saturday to Sunday or Monday; some weeks a midweek round before it, Tuesday or
        // Wednesday to Thursday, or at Christmas a Monday one two days after a Saturday's.
        if (index > 0 && !afterChristmas && chance(draw, 0.3)) round(friday - draw.oneOf([3, 3, 2, 1]) * DAY, friday - DAY);
        const christmas = chance(draw, 0.15);
        round(friday + draw.oneOf([0, 1, 1]) * DAY, friday + (christmas ? 2 : draw.oneOf([2, 3])) * DAY);
        if (christmas) round(friday + 3 * DAY, friday + 5 * DAY);
        afterChristmas = christmas;
        friday += 7 * DAY;
      }
      const openings = windowOpenings(new Map(rounds.map(({ first }, index) => [index + 1, first])));
      // Whatever the two make of a start, a round's own first and last match are in it.
      for (const [index, { first, last }] of rounds.entries()) for (const kickoff of [first, last]) if (windowGameweek(kickoff, openings) !== index + 1) add(differences, "a round's own match in another gameweek", rounds.map((each) => `${new Date(each.first).toUTCString().slice(0, 22)}-${new Date(each.last).toUTCString().slice(0, 22)}`).join(" | "));
      const starts: number[] = [];
      try {
        rounds.forEach(({ first }, index) => starts.push(ref.gameweekStart(first, rounds[index - 1]?.last ?? null)));
      } catch (error) { add(tally, (error as Error).message); continue; }
      add(tally, "compared windows");
      const says = rounds.map(({ first, last }) => `${new Date(first).toUTCString().slice(0, 22)}-${new Date(last).toUTCString().slice(0, 22)}`).join(" | ");
      const afterOneThursday = (index: number) => { const before = rounds[index - 1]; return before !== undefined && new Date(before.first).getUTCDay() === 4 && before.last - before.first < DAY; };
      starts.forEach((start, index) => { if (openings.get(index + 1) !== start) add(afterOneThursday(index) ? tally : differences, afterOneThursday(index) ? AFTER_ONE_THURSDAY : "a gameweek's start", `gw${index + 1} site ${new Date(openings.get(index + 1)!).toUTCString()} spec ${new Date(start).toUTCString()} ${says}`); });
      if (starts.some((start, index) => openings.get(index + 1) !== start)) continue;
      for (let match = 0; match < 12; match++) {
        const kickoff = draw.oneOf([rounds[0].first + draw.between(0, 40 * 24) * HOUR, ...starts, ...starts.map((start) => start - 1)]);
        const [spec, code] = [ref.gameweekOf({ fixtureId: 1, kickoff, state: "toCome" }, starts), windowGameweek(kickoff, openings)];
        if (spec !== code) add(differences, "a match's gameweek", `${new Date(kickoff).toUTCString()} site ${code} spec ${spec} ${says}`);
      }
    }
    print("windows covered", tally);
    print("windows DIFFERENCES", differences);
    expect([...differences.keys()]).toEqual([]);
  });
});

// --- A starter who leaves before the deadline ------------------------------------------------------

describe("a starter leaving the squad before the deadline", () => {
  test("dropped, signed for or traded, in ordinary leagues", { timeout: 60_000 }, () => {
    const draw = seededRandom(SEED + 3);
    const [tally, differences]: Tally[] = [new Map(), new Map()];
    for (let run = 0; run < HANDOVERS; run++) {
      const week = made(draw, false, false);
      const { rules, men, starters, bench } = week;
      const leaver = chance(draw, 0.05) && bench.length > 0 ? draw.oneOf(bench) : draw.oneOf(starters).playerCode;
      const how = draw.oneOf(["dropped", "signed", "traded"] as const);
      const arriving = how === "dropped" ? [] : [201, 202].slice(0, how === "traded" ? draw.between(0, 2) : 1);
      for (const code of arriving) {
        const positions = chance(draw, 0.05) ? [] : chance(draw, 0.1) ? (["GK"] as Position[]) : [draw.oneOf(OUTFIELD)];
        men.set(code, { code, club: 1, positions, line: null, stars: starsOf(draw, positions) });
      }
      const mode = lineupModeOf(rules, new Map());
      const players = { positions: new Map([...men.values()].map((man) => [man.code, man.positions])), rules: { areaLimits: rules.areaLimits, mode } as RulesInMode, ratingsOf: (code: number) => men.get(code)!.stars, inSquad: new Set([...men.keys()].filter((code) => code !== leaver)) };
      const row = { starters, bench } as Parameters<typeof withDropIn>[0];
      const after = (how === "dropped" ? withDropIn(row, leaver, players) : how === "signed" ? withSigningsIn(row, [{ signed: arriving[0], dropped: leaver }], players) : withTradeIn(row, { arriving, departed: [leaver] }, players)) ?? row;
      const { lineup, men: refMen } = refInputs({ ...week, vacated: [] });
      let spec: ref.TacticsLineup;
      try { spec = ref.starterLeaves(lineup, leaver, arriving, refMen) as ref.TacticsLineup; } catch (error) { add(tally, (error as Error).message); continue; }
      add(tally, `compared ${how}`);
      // As the row is read (lineup.ts `reconciled`): the man gone is named nowhere, one not named joins the end of the bench.
      const siteBench = after.bench.filter((code) => code !== leaver);
      const site = { eleven: starters.map((_, index) => { const code = after.starters[index].playerCode; return code === leaver ? null : code; }), bench: [...siteBench, ...arriving.filter((code) => !siteBench.includes(code) && !after.starters.some(({ playerCode }) => playerCode === code))] };
      const says = `${how} ${leaver} in ${arriving.map((code) => `${code}(${men.get(code)!.positions})`)} :: ${told({ ...week, matches: [] })}`;
      const index = starters.findIndex(({ playerCode }) => playerCode === leaver);
      const intoTheSlot = index < 0 || (spec.slots[index].area === starters[index].area && spec.slots[index].lane === starters[index].lane);
      if (index >= 0 && site.eleven[index] === null && !intoTheSlot && arriving.includes(spec.slots[index].playerId!)) { add(differences, SIGNED_ON_THE_BENCH, says); continue; }
      if (JSON.stringify(site) !== JSON.stringify({ eleven: spec.slots.map(({ playerId }) => playerId), bench: spec.bench })) { add(differences, `${how}: who is in`, `site ${JSON.stringify(site)} spec ${JSON.stringify([spec.slots.map(({ playerId }) => playerId), spec.bench])} ${says}`); continue; }
      if (index < 0 || spec.slots[index].playerId === null) continue;
      const [slot, his] = [spec.slots[index], after.starters[index]];
      if (slot.area !== his.area || ref.slotPosition(slot.area, slot.lane) !== ref.slotPosition(his.area, his.lane)) {
        // Picked as auto-subs pick, so the same question is with Craig (see the top).
        if (!intoTheSlot && (his.area !== starters[index].area || his.lane !== starters[index].lane)) add(tally, "with Craig: a sub's own position, or the nearest gap");
        else add(differences, `${how}: where`, `site ${his.area}/${his.lane} spec ${slot.area}/${slot.lane} ${says}`);
      } else if (slot.role !== REF_ROLE.get(roleIn(his as Cell, his.role).key)) add(differences, `${how}: his role`, `site ${his.role} spec ${slot.role} stars ${JSON.stringify(men.get(his.playerCode)!.stars.filter(({ area }) => area === his.area))} ${says}`);
    }
    print("leaving covered", tally);
    print("leaving DIFFERENCES", differences);
    expect([...differences.keys()].filter((kind) => kind !== SIGNED_ON_THE_BENCH)).toEqual([]);
  });
});

// --- The differences found, each at its smallest: put right since, still open, or with Craig ------

/** One of the site's presets on its first rules, every man a natural there and on for 90 minutes in one locked
 *  match, but `out`, who never got on; only `bench` sits. */
function smallest(preset: string, out: number, bench: Omit<Man, "club" | "line">[], doubleGameweek: LeagueRules["doubleGameweek"] = "bothMatches"): Gameweek {
  const cells = [...FIRST_RULES.presets.find(({ name }) => name === preset)!.cells].sort(byPitchOrder);
  const men = new Map<number, Man>(cells.map((cell, index) => [index + 1, { code: index + 1, club: 1, positions: [fromRef(ref.slotPosition(cell.area, cell.lane))], line: null, stars: [] }]));
  for (const man of bench) men.set(man.code, { ...man, club: 1, line: null });
  return {
    classic: false, rules: { ...FIRST_RULES, doubleGameweek }, men, starters: cells.map((cell, index) => ({ playerCode: index + 1, ...cell })), vacated: [], bench: bench.map(({ code }) => code),
    matches: [{ code: 1000, clubs: [1, 2], state: "locked" }],
    records: new Map([...men.keys()].map((code): [string, { played: boolean; arrived: boolean; stats: Record<string, number> }] => [`1000/${code}`, code === out ? { played: false, arrived: true, stats: {} } : { played: true, arrived: true, stats: { minutes: 90 } }])),
    overrides: new Map(), noMinutesByHand: new Set(), instructions: { attacking: "playOutFromTheBack", defensive: "clearIt" },
  };
}
const everyRole = (area: Area, position: Exclude<Position, "SS">, stars: (role: string) => number): RoleStars[] => DEFAULT_ROLES[position].map(({ key }) => ({ area, role: key, stars: stars(key) }));
const GOOD_GAME = { minutes: 90, goals_scored: 1, assists: 1, won_contest: 6, total_att_assist: 4, shot_off_target: 1, ontarget_scoring_att: 3, accurate_cross: 2, total_cross: 4, won_tackle: 1, poss_lost_all: 12 };

async function both(week: Gameweek) {
  const theirs = await site(week);
  const { lineup, men, price } = refInputs(week);
  return { theirs, spec: ref.teamTotal(lineup, men, week.rules.doubleGameweek === "bothMatches" ? "both" : "best", price) };
}

/** `signed` comes in for the starter `dropped`, both ways: who is in each slot, and the role in that one. */
function afterSigning(week: Gameweek, dropped: number, signed: Pick<Man, "code" | "positions" | "stars">) {
  week.men.set(signed.code, { ...signed, club: 1, line: null });
  const { men, starters, bench, rules } = week;
  const players = { positions: new Map([...men.values()].map((man) => [man.code, man.positions])), rules: { areaLimits: rules.areaLimits, mode: lineupModeOf(rules, new Map()) } as RulesInMode, ratingsOf: (code: number) => men.get(code)!.stars, inSquad: new Set([...men.keys()].filter((code) => code !== dropped)) };
  const row = { starters, bench } as Parameters<typeof withSigningsIn>[0];
  const after = (withSigningsIn(row, [{ signed: signed.code, dropped }], players) ?? row).starters;
  const { lineup, men: refMen } = refInputs(week);
  const spec = (ref.starterLeaves(lineup, dropped, [signed.code], refMen) as ref.TacticsLineup).slots;
  const index = starters.findIndex(({ playerCode }) => playerCode === dropped);
  return {
    site: { eleven: after.map(({ playerCode }) => (playerCode === dropped ? null : playerCode)), role: after[index].role },
    spec: { eleven: spec.map(({ playerId }) => playerId), role: spec[index].role },
  };
}

describe("smallest cases", () => {
  /** `out`'s man in this preset never got on, and one man sits on the bench: where each version puts him. */
  async function subIn(preset: string, out: Cell, position: "W" | "CAM") {
    const favourite = position === "W" ? "insideForward" : "numberTen";
    const rated = [...everyRole("attackingMidfield", "W", (role) => (role === favourite ? 5 : 1)), ...everyRole("attackingMidfield", "CAM", (role) => (role === favourite ? 5 : 1)), ...(position === "W" ? everyRole("midfield", "WM", () => 1) : [])];
    const week = smallest(preset, 0, [{ code: 101, positions: [position], stars: rated }]);
    const off = week.starters.find(({ area, lane }) => area === out.area && lane === out.lane)!.playerCode;
    week.records.set(`1000/${off}`, { played: false, arrived: true, stats: {} });
    week.records.set("1000/101", { played: true, arrived: true, stats: GOOD_GAME });
    const slot = (await site(week)).eleven[off - 1].slot!;
    const { lineup, men } = refInputs(week);
    const place = ref.whoCounts(lineup, men).eleven[off - 1].place as Extract<ref.Place, { mode: "tactics" }>;
    const team: TeamScoring = { instructions: [week.instructions.attacking, week.instructions.defensive], backLine: null };
    const [role, points] = [keyOf(place.position, place.role!), scoreMatch(GOOD_GAME, SET, cellOfPosition(place.position, place.area), keyOf(place.position, place.role!), team).total];
    return { site: [slot.cell.area, slot.cell.lane, roleIn(slot.cell, slot.role).key, slot.points], spec: [place.area, place.position, role, points] };
  }

  test("WITH CRAIG a sub who can't play the empty slot: the site puts him nearest it, S05.89 read into auto-subs in his own position on his best role", async () => {
    const found = {
      wingerForACentreMidfielder: await subIn("4-4-2", { area: "midfield", lane: "leftCentre" }, "W"),
      tenForALeftBack: await subIn("4-4-2", { area: "defence", lane: "left" }, "CAM"),
    };
    console.log(`out of the slot: ${JSON.stringify(found)}`);
    expect(found).toEqual({
      wingerForACentreMidfielder: { site: ["attackingMidfield", "leftCentre", "numberTen", 11], spec: ["attackingMidfield", "W", "insideForward", 12] },
      tenForALeftBack: { site: ["attackingMidfield", "left", "winger", 13], spec: ["attackingMidfield", "AM", "numberTen", 11] },
    });
    // The same winger, the first centre midfielder out, in every preset the site starts a league with.
    let [apart, together, silent] = [0, 0, 0];
    for (const { name, cells } of FIRST_PRESETS) {
      const out = cells.find(({ area, lane }) => area === "midfield" && ref.slotPosition(area, lane) === "CM");
      if (out === undefined) continue;
      try {
        const { site: ours, spec } = await subIn(name, out, "W");
        if (ours[2] === spec[2]) together += 1;
        else apart += 1;
      } catch (error) {
        if (!(error as Error).message.startsWith("silent")) throw error;
        silent += 1;
      }
    }
    console.log(`the winger isn't on his best role in ${apart} presets, is in ${together}, and has no free wing in ${silent}`);
  });

  test("S05.44 two roles tied for his most stars, neither the slot's first: the first of the two", () => {
    const week = smallest("4-4-2", 0, []);
    const stars = everyRole("attack", "ST", (role) => (role === "targetMan" || role === "pressingForward" ? 4 : 2));
    const { site, spec } = afterSigning(week, 10, { code: 201, positions: ["ST"], stars });
    expect(site).toEqual({ eleven: [1, 2, 3, 4, 5, 6, 7, 8, 9, 201, 11], role: "targetMan" });
    expect(spec).toEqual({ eleven: site.eleven, role: "target man" });
  });

  /** Ann's saved 4-4-2 of made-up men, her bench all centre midfielders, and the same for the reference. */
  async function annsLeague() {
    const league = await waiverLeague();
    await (await actingAs(league.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: sent(FOUR_FOUR_TWO) });
    const slots = FOUR_FOUR_TWO.starters.map(({ playerCode, ...cell }) => {
      const { area, lane } = heldCell(cell);
      return { playerId: playerCode, area, lane, role: ref.ROLES[ref.slotPosition(area, lane) as keyof typeof ref.ROLES][0] };
    });
    const men: ref.Man[] = SQUAD.map((code) => ({ playerId: code, positions: (STARTER_POSITIONS.get(code) ?? [BENCH_POSITION]).map(toRef), outings: [] }));
    const limits = Object.fromEntries(AREAS.map((area) => [area, area === "goalkeeper" ? { min: 1, max: 1 } : { min: 0, max: 10 }])) as ref.Limits<Area>;
    const lineup: ref.TacticsLineup = { mode: "tactics", slots, bench: [...FOUR_FOUR_TWO.bench], limits };
    const now = async () => {
      const { starters, bench } = await league.t.run((ctx) => lineupInGameweek(ctx, league.leagueId, league.annsTeam, NEXT));
      return { eleven: starters.map(({ playerCode }) => playerCode).toSorted(), bench };
    };
    const asSite = (after: ref.Lineup) => ({ eleven: (after as ref.TacticsLineup).slots.flatMap(({ playerId }) => playerId ?? []).toSorted(), bench: after.bench });
    return { league, lineup, men, now, asSite };
  }
  const inSlot = (area: Area, lane: string) => FOUR_FOUR_TWO.starters.find((starter) => starter.area === area && starter.lane === lane)!.playerCode;

  // Fails until the site is put right: nobody comes in, though the new man could.
  test("S05.76 a man signed for a starter whose slot he can't play comes on from the end of the bench when no sub before him can", async () => {
    const { league, lineup, men, now, asSite } = await annsLeague();
    // Four in midfield is the league's most, so none of her subs can come on for the left back; a third striker can.
    await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null }, areaLimits: { ...rules.areaLimits, midfield: { minimum: 0, maximum: 4 } } }));
    await league.t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", SAKA)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: ["ST"] });
    });
    await league.runWaivers();
    await league.pickUp(ANN, SAKA, inSlot("defence", "left"));
    const limits = { ...lineup.limits, midfield: { min: 0, max: 4 } };
    const spec = asSite(ref.starterLeaves({ ...lineup, limits }, inSlot("defence", "left"), [SAKA], [...men, { playerId: SAKA, positions: ["ST"], outings: [] }]));
    expect(spec.eleven).toHaveLength(11);
    expect(await now()).toEqual(spec);
  });

  // Fails until issue 4541: the injured man comes in, being first on the bench.
  test("S05.95 an injured sub is passed over for a fit one when a starter is released", async () => {
    const { league, lineup, men, now, asSite } = await annsLeague();
    const [injured, fit] = FOUR_FOUR_TWO.bench;
    const gone = inSlot("midfield", "leftCentre");
    await league.t.run((ctx) => ctx.db.insert("availabilitySettings", { code: injured, availability: "out", sidelineKind: "injury" }));
    await (await actingAs(league.t, COMMISSIONER)).mutation(api.squads.squads.release, { leagueId: league.leagueId, playerCode: gone });
    const spec = asSite(ref.starterLeaves(lineup, gone, [], men.map((man) => ({ ...man, injured: man.playerId === injured }))));
    expect(spec.eleven).toContain(fit);
    expect(await now()).toEqual(spec);
  });

  // The first fails until its slot scores nothing, the second is the same man with a sub who fits.
  test("spec/05 Auto-subs: a starter set to 0 minutes by hand, booked in the feed's record, scores nothing with nobody to replace him", async () => {
    const week = smallest("4-4-2", 0, []);
    week.records.set("1000/7", { played: true, arrived: true, stats: { minutes: 0, yellow_cards: 1 } });
    week.noMinutesByHand.add("1000/7");
    const { theirs, spec } = await both(week);
    expect(theirs.scored.autoSubs.unfilled).toEqual([7]);
    expect([spec.points![6], spec.outcome!.eleven[6].counts]).toEqual([0, null]);
    expect(theirs.total).toBe(spec.total);
  });

  test("S07.17 a starter set to 0 minutes by hand is covered by the first sub who fits", async () => {
    const week = smallest("4-4-2", 0, [{ code: 101, positions: ["CM"], stars: [] }]);
    week.records.set("1000/7", { played: true, arrived: true, stats: { minutes: 0, yellow_cards: 1 } });
    week.noMinutesByHand.add("1000/7");
    const { theirs, spec } = await both(week);
    expect([theirs.eleven[6].counts, spec.outcome!.eleven[6].counts]).toEqual([101, 101]);
    expect(theirs.total).toBe(spec.total);
  });

  // Fails until the site is put right: it starts at the Saturday's first kickoff.
  test("S05.72 S05.73 a weekend gameweek starts on its Friday when the one before was all on the Thursday, so didn't reach into it", () => {
    const at = (iso: string) => Date.parse(iso);
    const rounds = [{ first: at("2027-04-29T19:00:00Z"), last: at("2027-04-29T19:00:00Z") }, { first: at("2027-05-01T14:00:00Z"), last: at("2027-05-03T19:00:00Z") }];
    const openings = windowOpenings(new Map(rounds.map(({ first }, index) => [index + 1, first])));
    const movedToFriday = at("2027-04-30T19:00:00Z");
    expect(windowGameweek(movedToFriday, openings)).toBe(2);
  });

  // The postponed one fails until issue 4575.
  test.each(["abandoned", "awarded", "postponed"] as const)("S05.4 S05.6 S05.70 S03.14 best match, one of the two %s, and points lost in the other: his only match counts", async (state) => {
    const week = smallest("4-4-2", 0, [], "bestMatch");
    week.matches.push({ code: 1001, clubs: [1, 3], state });
    week.records.set("1000/7", { played: true, arrived: true, stats: { minutes: 20, red_cards: 1 } });
    const { theirs, spec } = await both(week);
    expect([theirs.eleven[6].slot!.points, spec.points![6]]).toEqual([-2, -2]);
    expect(theirs.total).toBe(spec.total);
  });

  test("S05.54 a postponed match the admin moved into the gameweek never holds it open, whoever holds its men", async () => {
    const played = async (clubs: [number, number]) => {
      const league = await scoresLeague();
      const row = { code: MOVED_IN, homeClubCode: clubs[0], awayClubCode: clubs[1] };
      const feedSends = (gameweek: number | null, kickoff: number | null) => league.t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...row, gameweek, kickoff }] });
      // Dated two gameweeks on; the admin brings it into this one, and then it is postponed.
      await feedSends(GAMEWEEK + 2, LEAGUE_KICKOFF + 14 * DAY_MS);
      await (await asAdmin(league.t)).mutation(api.gameweeks.matchMoves.move, { fixtureCode: MOVED_IN, gameweek: GAMEWEEK });
      await feedSends(null, null);
      const heldIn = await league.t.run(async (ctx) => { const { gameweek, kickoff } = (await ctx.db.query("fixtures").collect()).find(({ code }) => code === MOVED_IN)!; return { gameweek, kickoff }; });
      await fullTimeRecords(league);
      await lockMatch(league);
      const stored = await storeLeague(league);
      const { points, provisional } = (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams.find((team) => team.teamId === league.annsTeam)!;
      return { heldIn, stored, points, provisional };
    };
    const [nobodys, hulls] = [await played([901, 902]), await played([HULL, 902])];
    const heldIn = { gameweek: GAMEWEEK, kickoff: null };
    expect(nobodys).toMatchObject({ heldIn, stored: [GAMEWEEK], provisional: false });
    expect(hulls).toMatchObject({ heldIn, stored: [GAMEWEEK], provisional: false });
  });
});
