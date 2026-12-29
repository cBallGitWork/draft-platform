// A player's points for a match and a gameweek, worked out twice: by the site (a Sportmonks match read
// into records by sportmonksPlayerStats, priced by scoreTeam and basePoints under the site's first
// values), and by a version written afresh from the spec by someone who never saw the code
// (draft-player-points.ts). Seeded, so every run gives the same cases.

import { describe, expect, test } from "vitest";
import { ASSIST_RULE } from "../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE, SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import type { SportmonksEvent, SportmonksMan } from "../../../convex/football/feed/sportmonksMatch";
import { halfTimeReached, sportmonksPlayerStats } from "../../../convex/football/feed/sportmonksPlayerStats";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { basePoints } from "../../../convex/gameweekScorer/cardPoints";
import type { HeldMatch } from "../../../convex/gameweekScorer/heldMatches";
import { teamInGameweek, type GameweekInputs, type LeagueReads } from "../../../convex/gameweekScorer/teamGameweek";
import { FIRST_INSTRUCTIONS, instructionName, offeredOn } from "../../../convex/lineup/instructions";
import { positionOfSlot, type Cell, type SlotPosition } from "../../../convex/lineup/pitch";
import { backLineOf, FIRST_PRESETS, presetNameOf } from "../../../convex/lineup/presets";
import { DEFAULT_ROLES, roleIn, rolesOfSlot } from "../../../convex/lineup/roles";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS, FIRST_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch, type MatchPoints, type TeamScoring } from "../../../convex/scoring/scoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { scoreTeam, type PlayerMatch, type Substitution } from "../../../convex/scoring/teamPoints";
import { inTenths } from "../../../convex/scoring/values";
import { statsIfWhole, type PlayerMatchRecord } from "../../../convex/stats/matchRecords";
import { seededRandom } from "../../support/seededDraw";
import * as ref from "/private/tmp/claude-501/s/430005243856/scratchpad/r4/ref/draft-player-points.ts";

const SEED = 20261229;
const GAMEWEEKS = 1500;

/** The site's set as its one-off migrations leave a new deployment's. */
const SET: StoredScoringSet = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], roles: [...FIRST_ROLES], instructions: [...FIRST_INSTRUCTION_SCORING] };

type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;

// --- A match made up minute by minute, and the two versions' inputs from it ---------------------

interface Script {
  id: number;
  clubs: [number, number];
  state: "fullTime" | "live";
  men: Man[];
  events: SportmonksEvent[];
  ruled: { eventId: number; assisterId: number }[];
}
interface Man {
  id: number;
  club: number;
  started: boolean;
  /** When he came on (0 from kick-off, null never) and went off (null: finished it). */
  on: number | null;
  off: number | null;
  /** What he did, by the reference's names; empty when Sportmonks has sent none of it. */
  did: Partial<Record<ref.CountName, number>>;
  sentOff: "no" | "secondYellow" | "straightRed";
  sent: boolean;
  /** Booked on the bench without coming on, which counts for nothing (S07.12). */
  benchBooking: boolean;
}

const KEEPERS = [0, 11];
const manId = (club: number, index: number) => club * 100 + index;
const isKeeper = (id: number) => KEEPERS.includes(id % 100);

/** A moment as the reference counts it: 45+2 comes after 45 and before 46. */
const momentOf = ({ minute, extraMinute }: Pick<SportmonksEvent, "minute" | "extraMinute">) => minute! + (extraMinute ?? 0) / 100;

/** How many of each thing a man does in a match, at most. */
const MOST: Partial<Record<ref.CountName, number>> = {
  shots: 6, shotsOnTarget: 4, shotsOffTarget: 4, bigChancesMissed: 3, bigChancesCreated: 3, keyPasses: 5, throughBalls: 2,
  dribblesWon: 6, dribbledPast: 5, dispossessed: 5, possessionLost: 25, foulsDrawn: 5, fouls: 5, offsides: 4,
  tacklesWon: 5, lastManTackles: 2, interceptions: 5, recoveries: 11, clearances: 11, blocks: 4, aerialsWon: 8, aerialsLost: 8,
};

function script(draw: Draw, id: number, clubs: [number, number]): Script {
  const state = chance(draw, 0.9) ? "fullTime" : "live";
  const men: Man[] = clubs.flatMap((club) => {
    const keeper = draw.oneOf(KEEPERS);
    const outfield = [...Array(20).keys()].filter((index) => !KEEPERS.includes(index));
    const starters = new Set([keeper]);
    while (starters.size < 11) starters.add(draw.oneOf(outfield));
    return [...Array(20).keys()].map((index): Man => ({
      id: manId(club, index), club, started: starters.has(index), on: starters.has(index) ? 0 : null, off: null,
      did: {}, sentOff: "no", sent: !chance(draw, 0.03), benchBooking: chance(draw, 0.05),
    }));
  });
  // Each event at a moment of its own: what happens inside one minute, the spec doesn't settle.
  const moments = new Map<number, Pick<SportmonksEvent, "minute" | "extraMinute">>();
  const wanted = draw.between(4, 24);
  while (moments.size < wanted) {
    const minute = chance(draw, 0.15) ? draw.oneOf([1, 45, 45, 46, 59, 60, 61, 89, 90]) : draw.between(1, 90);
    const extraMinute = (minute === 45 || minute === 90) && chance(draw, 0.7) ? draw.between(1, 8) : null;
    moments.set(momentOf({ minute, extraMinute }), { minute, extraMinute });
  }
  const events: SportmonksEvent[] = [];
  const ruled: Script["ruled"] = [];
  const score: [number, number] = [0, 0];
  const add = (man: Man, what: ref.CountName) => (man.did[what] = (man.did[what] ?? 0) + 1);
  for (const [moment, at] of [...moments].sort(([one], [other]) => one - other)) {
    const eventId = id * 1000 + events.length;
    const side = draw.oneOf([0, 1] as const);
    const on = men.filter((man) => man.club === clubs[side] && man.on !== null && man.off === null);
    if (on.length < 9) continue;
    const man = draw.oneOf(on.filter((one) => !isKeeper(one.id)));
    const event = (typeId: number, more: Partial<SportmonksEvent> = {}): SportmonksEvent => ({
      id: eventId, typeId, ...at, teamId: man.club, playerId: man.id, relatedPlayerId: null, result: null, info: null, addition: null, ...more,
    });
    const roll = draw.next();
    if (roll < 0.4) {
      const own = chance(draw, 0.1);
      const pen = !own && chance(draw, 0.15);
      const scoring = own ? 1 - side : side;
      score[scoring] += 1;
      const mate = draw.oneOf(on.filter((one) => one !== man));
      const helped = !own && !pen && chance(draw, 0.7) ? (chance(draw, 0.85) ? "named" : "ruled") : "none";
      add(man, own ? "ownGoals" : "goals");
      if (helped !== "none") add(mate, "assists");
      if (helped === "ruled") ruled.push({ eventId, assisterId: mate.id });
      const typeId = own ? SM_EVENT_TYPE.ownGoal : pen ? SM_EVENT_TYPE.penaltyGoal : SM_EVENT_TYPE.goal;
      events.push(event(typeId, { relatedPlayerId: helped === "named" ? mate.id : null, result: `${score[0]}-${score[1]}` }));
    } else if (roll < 0.75) {
      const keeperOff = chance(draw, 0.05);
      const off = keeperOff ? on.find((one) => isKeeper(one.id))! : man;
      const waiting = men.filter((one) => one.club === man.club && one.on === null && isKeeper(one.id) === isKeeper(off.id));
      if (waiting.length === 0) continue;
      const coming = draw.oneOf(waiting);
      off.off = moment;
      coming.on = moment;
      events.push(event(SM_EVENT_TYPE.substitution, { playerId: coming.id, relatedPlayerId: off.id }));
    } else if (roll < 0.93) {
      if (man.did.yellows === 1) {
        man.sentOff = "secondYellow";
        man.off = moment;
        events.push(event(SM_EVENT_TYPE.secondYellow));
      } else {
        add(man, "yellows");
        events.push(event(SM_EVENT_TYPE.yellowCard));
      }
    } else if (roll < 0.96) {
      man.sentOff = "straightRed";
      man.off = moment;
      events.push(event(SM_EVENT_TYPE.redCard));
    } else {
      add(man, "penaltiesMissed");
      events.push(event(SM_EVENT_TYPE.missedPenalty));
      if (chance(draw, 0.7)) add(men.find((one) => one.club !== man.club && isKeeper(one.id) && one.on !== null && one.off === null)!, "penaltiesSaved");
    }
  }
  // No event names the keeper who saved a penalty, so one with nothing sent has none (S07.16).
  for (const man of men) if (!man.sent) delete man.did.penaltiesSaved;
  // The rest of what each man did, and only of a man Sportmonks sent anything for.
  for (const man of men) {
    if (man.on === null || !man.sent) continue;
    for (const [what, most] of Object.entries(MOST) as [ref.CountName, number][]) man.did[what] = chance(draw, 0.45) ? 0 : draw.between(0, most);
    const partOf = (total: ref.CountName, good: ref.CountName, bad: ref.CountName, most: number) => {
      man.did[total] = draw.between(0, most);
      man.did[good] = draw.between(0, man.did[total]!);
      man.did[bad] = man.did[total]! - man.did[good]!;
    };
    partOf("passes", "accuratePasses", "misplacedPasses", 95);
    partOf("longBalls", "accurateLongBalls", "failedLongBalls", chance(draw, 0.5) ? 24 : 6);
    partOf("crosses", "accurateCrosses", "failedCrosses", chance(draw, 0.5) ? 12 : 2);
    man.did.tackles = man.did.tacklesWon! + (chance(draw, 0.6) ? 0 : draw.between(1, 3));
    man.did.duelsWon = man.did.aerialsWon! + draw.between(0, 7);
    if (chance(draw, 0.06)) man.did.errorsLeadingToShot = 1;
    if (chance(draw, 0.04)) man.did.errorsLeadingToGoal = 1;
    if (isKeeper(man.id)) {
      man.did.saves = draw.between(0, 9);
      man.did.savesInsideBox = draw.between(0, man.did.saves);
      man.did.highClaims = draw.between(0, 4);
      man.did.punches = draw.between(0, 2);
    }
  }
  return { id, clubs, state, men, events, ruled };
}

/** Goals his club let in, by the moment: an own goal is let in by the scorer's own side. */
const letInBy = ({ events }: Script, club: number): number[] =>
  events.filter((event) => event.result !== null && (event.typeId === SM_EVENT_TYPE.ownGoal ? event.teamId === club : event.teamId !== club)).map(momentOf);

/** Whole minutes on the pitch. Sportmonks is taken to send 1 for a man on in the 90th or its added
 *  time; one it sends nothing for has only the match's minutes, 0 (the reference calls that silent:
 *  its own test is below). */
const minutesOf = ({ on, off, sent }: Man) => Math.max(sent ? 1 : 0, Math.floor(Math.min(off ?? 90, 90)) - Math.floor(on!));

/** The reference's stats for him, or null while his record hasn't come. */
function told(match: Script, man: Man): ref.MatchStats | null {
  if (man.on === null) return { played: false, minutes: 0, clubConcededByHalfTime: 0 };
  if (!man.sent && match.state === "live") return null;
  const letIn = letInBy(match, man.club);
  return {
    played: true, minutes: minutesOf(man), ...man.did, sentOff: man.sentOff,
    concededWhileOn: ref.goalsConcededWhileOn(man.on, man.off, letIn),
    clubConcededByHalfTime: letIn.filter((at) => at < 46).length,
  };
}

/** The reference's name for each stat, as the catalogue has it. */
const FEED: Partial<Record<ref.CountName, string>> = {
  goals: "goals_scored", assists: "assists", ownGoals: "own_goals", penaltiesSaved: "penalties_saved", penaltiesMissed: "penalties_missed", saves: "saves",
  concededWhileOn: "goals_conceded", shots: "total_scoring_att", shotsOnTarget: "ontarget_scoring_att", shotsOffTarget: "shot_off_target",
  bigChancesMissed: "big_chance_missed", bigChancesCreated: "big_chance_created", keyPasses: "total_att_assist", throughBalls: "accurate_through_ball",
  passes: "total_pass", accuratePasses: "accurate_pass", longBalls: "total_long_balls", accurateLongBalls: "accurate_long_balls",
  crosses: "total_cross", accurateCrosses: "accurate_cross", dribblesWon: "won_contest", dribbledPast: "challenge_lost", dispossessed: "dispossessed",
  possessionLost: "poss_lost_all", foulsDrawn: "was_fouled", fouls: "fouls", offsides: "total_offside", tackles: "total_tackle", tacklesWon: "won_tackle",
  lastManTackles: "last_man_tackle", interceptions: "interception", recoveries: "ball_recovery", clearances: "total_clearance", blocks: "outfielder_block",
  duelsWon: "duel_won", aerialsWon: "aerial_won", aerialsLost: "aerial_lost", savesInsideBox: "saved_ibox", highClaims: "good_high_claim", punches: "punches",
  errorsLeadingToShot: "error_lead_to_shot", errorsLeadingToGoal: "error_lead_to_goal",
};

/** The match as Sportmonks would send it, read by the site into its records. */
function recordsOf(draw: Draw, match: Script): Map<number, PlayerMatchRecord> {
  const ruledFor = (id: number) => match.ruled.filter(({ assisterId }) => assisterId === id).length;
  const men = match.men.map((man): SportmonksMan => {
    const stats: SportmonksMan["stats"] = [];
    const send = (stat: string, value: number) => {
      // Sportmonks mostly leaves a nought out.
      if (value !== 0 || chance(draw, 0.2)) stats.push({ typeId: SPORTMONKS_STAT_IDS[stat], value });
    };
    if (man.on !== null && man.sent) {
      const his = told(match, man)!;
      send("minutes", his.minutes);
      for (const [name, stat] of Object.entries(FEED) as [ref.CountName, string][]) {
        send(stat, (his[name] ?? 0) - (name === "assists" ? ruledFor(man.id) : 0));
      }
      // A second yellow comes with his first, or both, and with or without a red beside it.
      const off = man.sentOff === "secondYellow";
      send("yellow_cards", off ? draw.between(1, 2) : (man.did.yellows ?? 0));
      send("red_cards", man.sentOff === "straightRed" || (off && chance(draw, 0.5)) ? 1 : 0);
      send("second_yellow", off ? 1 : 0);
    } else if (man.on === null && man.benchBooking) {
      stats.push({ typeId: SPORTMONKS_STAT_IDS.yellow_cards, value: 1 });
    }
    return { playerId: man.id, teamId: man.club, started: man.started, formationField: null, formationPosition: null, stats };
  });
  const [home, away] = match.clubs.map((club) => letInBy(match, club).length);
  const stateId = match.state === "fullTime" ? SM_STATE.fullTime : SM_STATE.secondHalf;
  const records = sportmonksPlayerStats({
    score: { fixtureCode: match.id, state: match.state, homeGoals: away, awayGoals: home, minutes: match.state === "live" ? 88 : null },
    homeTeamId: match.clubs[0], awayTeamId: match.clubs[1], halfTime: halfTimeReached(stateId), men, events: match.events,
    ruledAssists: match.ruled.map((one) => ({ ...one, rule: ASSIST_RULE.lastPass, settled: true })),
  });
  return new Map(records.map((record) => [record.playerCode, record]));
}

// --- The two versions' names for one another ------------------------------------------------------

const POSITION: Record<SlotPosition, ref.SlotPosition> = { GK: "GK", FB: "FB", CB: "CB", WB: "WB", CDM: "DM", WM: "WM", CM: "CM", W: "W", CAM: "AM", ST: "ST" };
const CATEGORY: Record<string, ref.Category> = {
  minutes: "minutes", goals_scored: "goals", assists: "assists", clean_sheets: "cleanSheet", goals_conceded: "goalsConceded", saves: "saves",
  penalties_saved: "penaltiesSaved", penalties_missed: "penaltiesMissed", yellow_cards: "yellowCards", red_cards: "redCards", own_goals: "ownGoals",
};

/** The reference's role for one of the site's, with the site's bars: the spec prints none. */
function roleOf(cell: Cell, key: string): { role: ref.Role; bars: ref.RoleBars } {
  const position = positionOfSlot(cell);
  const name = DEFAULT_ROLES[position].find((each) => each.key === key)!.name.replace("centre-back", position === "CB" ? "CB" : "centre-back");
  const role = ref.ROLES[POSITION[position]][name];
  if (role === undefined) throw new Error(`the reference has no ${name} at ${position}`);
  const { bonus, cost } = FIRST_ROLES.find((each) => each.role === key)!;
  return { role, bars: { bonus: [...bonus.bars], cost: [...cost.bars] } };
}

/** Plain base categories, by the reference's names. */
const linesOf = (scored: MatchPoints) => Object.fromEntries(scored.categories.map(({ stat, points }) => [CATEGORY[stat], points]));

const isSilent = (error: unknown): error is Error => error instanceof Error && error.message.startsWith("silent: ");

// --- A fantasy side and its gameweek ----------------------------------------------------------------

interface Tally {
  compared: number;
  teams: number;
  doubles: number;
  silent: Map<string, number>;
}

/** Whom Keep it tight early counts as a starter (S05.16): the fantasy eleven's men, as the spec's words
 *  read, or the men who started the real match, as the site has it. */
type TightEarly = "fantasy" | "real";

/** One random gameweek scored both ways: what differs, in words. */
function compareGameweek(seed: number, tightEarly: TightEarly, tally: Tally): string[] {
  const draw = seededRandom(seed);
  const found: string[] = [];
  // Clubs 1 to 4 play; 1 and 3 may have a double; club 5 has a blank week.
  const matches = [script(draw, 1, [1, 2]), script(draw, 2, [3, 4]), ...(chance(draw, 0.5) ? [script(draw, 3, [3, 1])] : [])];
  const records = matches.map((match) => recordsOf(draw, match));

  const preset = draw.oneOf(chance(draw, 0.25) ? FIRST_PRESETS.slice(-2) : FIRST_PRESETS);
  const cells = preset.cells;
  const pool = [1, 2, 3, 4, 1, 3, 5].flatMap((club) => [...Array(20).keys()].map((index) => manId(club, index)));
  const taken = new Set<number>();
  const pick = (keeper: boolean): number => {
    const man = draw.oneOf(pool.filter((id) => !taken.has(id) && isKeeper(id) === keeper && (Math.floor(id / 100) !== 5 || chance(draw, 0.05))));
    taken.add(man);
    return man;
  };
  const starters = cells.map((cell) => ({ ...cell, playerCode: pick(cell.area === "goalkeeper"), role: draw.oneOf(rolesOfSlot(cell, cells)).key as string | undefined }));
  const bench = [pick(true), ...Array.from({ length: 6 }, () => pick(false))];
  const instructions = (["attacking", "defensive"] as const).map((side) => draw.oneOf(offeredOn(side, cells, FIRST_INSTRUCTIONS)).key);
  const backLine = backLineOf(cells, FIRST_PRESETS);
  const team: TeamScoring = { instructions, backLine: backLine && { formation: presetNameOf(cells, FIRST_PRESETS)!, scoring: backLine } };

  const truthOf = (id: number) =>
    matches.flatMap((match, index) => {
      const man = match.men.find((one) => one.id === id);
      return man === undefined ? [] : [{ match, man, record: records[index].get(id)! }];
    });
  const overrides = new Map([...taken].filter(() => chance(draw, 0.02)).map((id) => [id, draw.between(-3, 12)]));
  const playerMatches = new Map(
    [...taken].map((id): [number, PlayerMatch[]] => [id, truthOf(id).map(({ match, record }, index) => ({
      record: statsIfWhole(record), final: match.state === "fullTime", ...(index === 0 && overrides.has(id) && { override: overrides.get(id) }),
    }))]),
  );
  // Each starter who played in none of his matches is covered by the first bench man of his kind who played.
  const played = (id: number) => truthOf(id).some(({ man }) => man.on !== null);
  const substitutions: Substitution[] = [];
  for (const { playerCode, role, ...cell } of starters) {
    if (played(playerCode)) continue;
    const on = bench.find((id) => played(id) && isKeeper(id) === isKeeper(playerCode) && !substitutions.some((one) => one.on === id));
    if (on !== undefined) substitutions.push({ off: playerCode, on, cell, role });
  }
  const doubleGameweekRule = draw.oneOf(["bothMatches", "bestMatch"] as const);
  const scored = scoreTeam({
    lineup: { starters, bench }, matches: playerMatches, set: SET, doubleGameweekRule, substitutions, team,
    benchCells: new Map(bench.map((id) => [id, { area: isKeeper(id) ? "goalkeeper" : "midfield", lane: "centre" }])),
  });

  let total: number | null = 0;
  for (const slot of [...scored.starters, ...scored.bench].filter((each) => each.counts)) {
    const place: ref.LineupPlace = scored.starters.includes(slot) ? "starter" : "autoSub";
    const his = truthOf(slot.playerCode);
    const twoAtTheBack = cells.filter((cell) => cell.area === "defence").length === 2;
    const lineupFor = (started: boolean): ref.InLineup => ({
      slot: slot.cell, twoAtTheBack, ...roleOf(slot.cell, roleIn(slot.cell, slot.role).key),
      place: tightEarly === "fantasy" ? place : started ? "starter" : "autoSub",
      attacking: instructionName(instructions[0]) as ref.AttackingInstruction, defensive: instructionName(instructions[1]) as ref.DefensiveInstruction,
    });
    const given = his.map(({ match, man }, index): ref.PlayerMatch => ({
      state: "played", stats: told(match, man), ...(index === 0 && overrides.has(slot.playerCode) && { override: overrides.get(slot.playerCode) }),
    }));
    const who = `gameweek ${seed}, man ${slot.playerCode} (${place}) at ${positionOfSlot(slot.cell)}, ${preset.name}, ${instructions.join(" + ")}, ${doubleGameweekRule}`;
    try {
      const mine = given.map((match, index) => ref.matchPoints(match, lineupFor(his[index].man.started)));
      mine.forEach((expected, index) => {
        const got = slot.matches[index];
        const [attacking = 0, defensive = 0] = got.instructions?.map(({ points }) => points) ?? [];
        const site = got.total === null ? null : { base: linesOf(got), role: got.role?.points ?? 0, attacking, defensive, total: got.total };
        const spec = expected === null ? null : {
          base: { ...expected.base }, total: expected.total,
          ...(expected.override === null ? { role: expected.role.net, attacking: expected.attacking, defensive: expected.defensive } : { role: 0, attacking: 0, defensive: 0 }),
        };
        tally.compared += 1;
        for (const key of ["base", "role", "attacking", "defensive", "total"] as const) {
          if (JSON.stringify(sorted(site?.[key])) !== JSON.stringify(sorted(spec?.[key]))) {
            found.push(`${who}, match ${index + 1}: ${key} is ${JSON.stringify(site?.[key])} on the site, ${JSON.stringify(spec?.[key])} by the spec; he ${JSON.stringify(given[index].stats)}`);
          }
        }
      });
      const samePlace = his.every(({ man }) => man.started === his[0].man.started) || tightEarly === "fantasy";
      const rule = doubleGameweekRule === "bothMatches" ? "both" : "best";
      const totals = mine.flatMap((each) => (each === null ? [] : [each.total]));
      const week = samePlace ? ref.gameweekPoints(given, lineupFor(his[0]?.man.started ?? true), rule) : rule === "both" ? inTenths(totals.reduce((sum, each) => sum + each, 0)) : Math.max(...totals);
      if (his.length > 1) tally.doubles += 1;
      if ((slot.points ?? 0) !== week) found.push(`${who}: his gameweek is ${slot.points} on the site, ${week} by the spec`);
      if (total !== null) total = inTenths(total + week);
    } catch (error) {
      if (!isSilent(error)) throw error;
      tally.silent.set(error.message, (tally.silent.get(error.message) ?? 0) + 1);
      total = null;
    }
  }
  if (total !== null) {
    tally.teams += 1;
    if (scored.total !== total) found.push(`gameweek ${seed}: the side has ${scored.total} on the site, ${total} by the spec`);
  }
  return found;
}

/** An object's keys in order, so two that say the same read the same. */
const sorted = (value: unknown): unknown =>
  typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).sort(([one], [other]) => one.localeCompare(other)).map(([key, each]) => [key, each === 0 ? 0 : each])) : value;

const newTally = (): Tally => ({ compared: 0, teams: 0, doubles: 0, silent: new Map() });

describe("a side's points, from Sportmonks' match to the gameweek's total", () => {
  test("every category, role, instruction, double and total is the spec's, Keep it tight early's starters read as the real match's", { timeout: 60_000 }, () => {
    const tally = newTally();
    const found = Array.from({ length: GAMEWEEKS }, (_, index) => compareGameweek(SEED + index, "real", tally)).flat();
    console.info(`${GAMEWEEKS} gameweeks from seed ${SEED}: ${tally.compared} player matches, ${tally.doubles} doubles, ${tally.teams} whole sides; skipped as silent: ${JSON.stringify([...tally.silent])}`);
    console.info(`${found.length} differences`);
    expect(found.slice(0, 5)).toEqual([]);
  });

  test("S05.16: Keep it tight early scores every man of the eleven on his club's half-time score, and no man off the bench", { timeout: 60_000 }, () => {
    const found = Array.from({ length: 400 }, (_, index) => compareGameweek(SEED + index, "fantasy", newTally())).flat();
    console.info(`Keep it tight early read as the fantasy eleven's: ${found.length} differences in 400 gameweeks`);
    expect(found.filter((each) => each.includes(": defensive is")).map((each) => each.slice(0, 330)).slice(0, 4)).toEqual([]);
  });
});

test("the card's base points at each position are the spec's, with no role, instruction or two at the back", () => {
  let compared = 0;
  for (let seed = SEED; seed < SEED + 150; seed += 1) {
    const draw = seededRandom(seed);
    const match = script(draw, 1, [1, 2]);
    const records = recordsOf(draw, match);
    for (const man of match.men) {
      const stats = told(match, man);
      for (const position of Object.keys(POSITION) as SlotPosition[]) {
        // A keeper's saves are only ever his in goal: the spec is silent anywhere else.
        if ((position === "GK") !== isKeeper(man.id)) continue;
        const [site] = basePoints(statsIfWhole(records.get(man.id)!), SET, [position]);
        try {
          expect(site.total, `gameweek ${seed}, man ${man.id} at ${position}, ${JSON.stringify(stats)}`).toBe(stats === null ? null : ref.cardPoints(stats, POSITION[position]));
          compared += 1;
        } catch (error) {
          if (!isSilent(error)) throw error;
        }
      }
    }
  }
  console.info(`${compared} card prices compared`);
});

// --- The smallest case of each difference left standing -------------------------------------------

const TIGHT: TeamScoring = { instructions: ["playOutFromTheBack", "keepItTightEarly"], backLine: null };
const CENTRE_MID: Cell = { area: "midfield", lane: "leftCentre" };

/** One man's record from a 0-0 between clubs 1 and 2 at full time. */
function recordIn(man: Pick<SportmonksMan, "playerId" | "started" | "stats">, events: SportmonksEvent[] = []): PlayerMatchRecord {
  return sportmonksPlayerStats({
    score: { fixtureCode: 1, state: "fullTime", homeGoals: 0, awayGoals: 0, minutes: null },
    homeTeamId: 1, awayTeamId: 2, halfTime: true, events, ruledAssists: [],
    men: [{ ...man, teamId: 1, formationField: null, formationPosition: null }],
  })[0];
}
const minutesSent = (value: number) => [{ typeId: SPORTMONKS_STAT_IDS.minutes, value }];
const eventAt = (minute: number, typeId: number, playerId: number, relatedPlayerId: number | null = null): SportmonksEvent => ({
  id: minute, typeId, minute, extraMinute: null, teamId: 1, playerId, relatedPlayerId, result: null, info: null, addition: null,
});

/** A 4-4-2's gameweek through the table's own scorer (teamInGameweek): every man on 90 minutes of a 0-0
 *  but the first centre midfielder, whose record is `his`, and one CM on the bench, `sub`. */
async function elevenWith(his: PlayerMatchRecord, sub: PlayerMatchRecord) {
  const { cells } = FIRST_PRESETS[0];
  const midfielder = cells.findIndex((cell) => cell.area === "midfield" && cell.lane === "leftCentre");
  const starters = cells.map((cell, index) => ({ ...cell, playerCode: index === midfielder ? his.playerCode : 100 + index }));
  const records = [his, sub, ...starters.filter(({ playerCode }) => playerCode !== his.playerCode).map(({ playerCode }) => recordIn({ playerId: playerCode, started: true, stats: minutesSent(90) }))];
  const positions = new Map<number, string[]>([...starters.map(({ playerCode, ...cell }): [number, string[]] => [playerCode, [positionOfSlot(cell)]]), [sub.playerCode, ["CM"]]]);
  const match = { fixture: { code: 1, homeCode: 1, awayCode: 2, kickoffTime: 1, gameweek: 1 }, status: { state: "locked" }, records: new Map(records.map((record) => [record.playerCode, record])), overrides: new Map() } as unknown as HeldMatch;
  const team = "team" as never;
  const reads = { player: async (code: number) => ({ clubCode: 1, positions: positions.get(code)!, line: null }) } as unknown as LeagueReads;
  const inputs = {
    set: SET, rules: FIRST_RULES, matches: [match], kept: new Map(), teamOverrides: new Map(),
    lineups: new Map([[team, { starters, bench: [sub.playerCode], vacated: [], instructions: { attacking: "playOutFromTheBack", defensive: "keepItTightEarly" } }]]),
  } as unknown as GameweekInputs;
  const { team: scored } = await teamInGameweek(reads, inputs, team);
  const slot = (code: number) => {
    const { points, counts, matches } = [...scored.starters, ...scored.bench].find(({ playerCode }) => playerCode === code)!;
    return { points, counts, tight: matches[0].instructions?.find(({ instruction }) => instruction === "keepItTightEarly")?.points ?? null };
  };
  return { his: slot(his.playerCode), sub: slot(sub.playerCode) };
}

const HIS = 50;
const SUB = 60;
const REPLACED = 70;

test("S05.16 smallest: a man off your bench, who started for his club, gets nothing from Keep it tight early; a man of your eleven who came on for his club does", async () => {
  const unused = recordIn({ playerId: HIS, started: false, stats: [] });
  const subbedOn = await elevenWith(unused, recordIn({ playerId: SUB, started: true, stats: minutesSent(90) }));
  const cameOn = await elevenWith(
    recordIn({ playerId: HIS, started: false, stats: minutesSent(30) }, [eventAt(60, SM_EVENT_TYPE.substitution, HIS, REPLACED)]),
    recordIn({ playerId: SUB, started: true, stats: minutesSent(90) }),
  );
  expect({ offYourBench: subbedOn.sub, inYourEleven: cameOn.his }).toEqual({ offYourBench: { points: 3, counts: true, tight: 0 }, inYourEleven: { points: 2, counts: true, tight: 1 } });
});

test("S07.16, S10.1 smallest: a starter who came on in the 90th with nothing sent for him gets his 1 for playing, or is subbed for being on 0 minutes", async () => {
  const late = recordIn({ playerId: HIS, started: false, stats: [] }, [eventAt(90, SM_EVENT_TYPE.substitution, HIS, REPLACED)]);
  const { his, sub } = await elevenWith(late, recordIn({ playerId: SUB, started: true, stats: minutesSent(90) }));
  expect({ minutes: late.stats.minutes, hisPoints: his.points, subbed: sub.counts, someoneScored: (his.counts && his.points! > 0) || sub.counts }).toMatchObject({ someoneScored: true });
});

test("FPL's own scoring smallest: a man booked, then shown a straight red, costs -3 for his cards, not -4", () => {
  const record = recordIn({ playerId: HIS, started: true, stats: [] }, [eventAt(20, SM_EVENT_TYPE.yellowCard, HIS), eventAt(70, SM_EVENT_TYPE.redCard, HIS)]);
  const lines = linesOf(scoreMatch(record.stats, SET, CENTRE_MID, undefined, TIGHT));
  expect(lines.yellowCards! + lines.redCards!).toBe(-3);
});
