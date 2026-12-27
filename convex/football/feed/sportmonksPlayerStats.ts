// Each man's match stats from one Sportmonks match (#1415, spec/07 `S07.4`, `S07.7`, `S07.10`): a
// `sportmonksMatches` row's lineups, `lineups.details` and events, with its score, to one record per
// man in either team sheet, in `playerMatchStats`' shape. Each statistic type Sportmonks sends becomes
// the catalogue stats SPORTMONKS_STAT_IDS gives it; the ones no type sends (NOT_IN_SPORTMONKS) that a
// match settles are worked out here: appearance, start and subs from the lineups and substitution
// events, result and winning goal from the score and goal events, the clean sheet from his minutes
// and the goals let in while he was on, as FPL gives it (#2545), and the half-time clean sheet and
// goals conceded from the goal events' minutes. An assist the site's own rules give (spec/24) is
// added to the count Sportmonks sends (`S24.15`). A man with none of his own sent at full time has
// what the events show (sportmonksEventStats.ts, `S07.16`). Pure; sportmonksStoreMatch.ts stores what it gives.

import type { ScoreRead } from "../matches/scoreReads";
import { CLEAN_SHEET_MINUTES, HALF_TIME_STATS } from "../../scoring/statKeys";
import { groupedBy } from "../../shared/groupedBy";
import { seasonStartYear } from "../../shared/time";
import { ASSISTS, CLEAN_SHEETS, FOR_BEING_ON, MINUTES_STAT, type PlayerMatchRecord } from "../../stats/matchRecords";
import { assistsToAdd, type RuledAssist } from "./sportmonksAssists";
import { cardsOf, GOAL_TYPES, SENT_OFF_TYPES, toldByEvents, unnamedMen, type UnnamedMan } from "./sportmonksEventStats";
import { SECOND_HALF, SM_EVENT_TYPE, SM_STATE } from "./sportmonksIds";
import { fieldPlace } from "./sportmonksPositions";
import { SPORTMONKS_STAT_IDS } from "./sportmonksStats";
import type { SportmonksEvent, SportmonksMan } from "./sportmonksMatch";
import { SPORTMONKS, type RawPeriod } from "./sportmonksRaw";

/** The catalogue stats worked out here, as statCatalogueList.ts names them. */
export const WORKED_OUT = {
  ...FOR_BEING_ON,
  winningGoal: "winning_goal",
  cleanSheet: CLEAN_SHEETS,
  cleanSheetHalfTime: HALF_TIME_STATS.cleanSheet,
  goalsConcededHalfTime: HALF_TIME_STATS.goalsConceded,
} as const;

/** The catalogue stats a match's record can hold: each one Sportmonks sends or we work out here. */
export const HELD_STATS: ReadonlySet<string> = new Set([...Object.keys(SPORTMONKS_STAT_IDS), ...Object.values(WORKED_OUT)]);

/** The last minute of the first half: a goal in its added time (45+2') is before half-time
 *  (Craig, 9 Nov 2026, on #990, `S05.16`). */
const HALF_TIME_MINUTE = 45;

/** Sportmonks' match states before half-time, when its first-half score isn't settled yet. */
const BEFORE_HALF_TIME: ReadonlySet<number> = new Set([
  SM_STATE.notStarted,
  SM_STATE.firstHalf,
  SM_STATE.postponed,
  SM_STATE.toBeAnnounced,
  SM_STATE.delayed,
]);

/** Whether a match in this Sportmonks state has reached half-time. */
export function halfTimeReached(stateId: number): boolean {
  return !BEFORE_HALF_TIME.has(stateId);
}

/** Whether a read shows the second half begun: a match stopped early says nothing by its state of
 *  how far it got. One stopped at half-time itself reads as not having reached it. */
export function secondHalfStarted(periods: readonly RawPeriod[] | undefined): boolean {
  return periods?.some(({ description }) => description === SECOND_HALF) ?? false;
}

/** Each statistic type id and the catalogue stats it fills: one type can fill two (TACKLES). */
const STATS_BY_TYPE: ReadonlyMap<number, readonly string[]> = Object.entries(SPORTMONKS_STAT_IDS).reduce((byType, [stat, typeId]) => {
  byType.set(typeId, [...(byType.get(typeId) ?? []), stat]);
  return byType;
}, new Map<number, string[]>());

/** What the mapper reads of one match. */
export interface SportmonksMatchRead {
  score: ScoreRead;
  /** Sportmonks' ids for the home and away sides. */
  homeTeamId: number;
  awayTeamId: number;
  /** Whether the match has reached half-time (`halfTimeReached`, `secondHalfStarted`). */
  halfTime: boolean;
  men: readonly SportmonksMan[];
  /** In the order they happened (sportmonksMatch.ts's order). */
  events: readonly SportmonksEvent[];
  /** Its goals sent with no assister, each ruled (sportmonksAssists.ts). */
  ruledAssists: readonly RuledAssist[];
  /** Whether his cards are counted from the events, as his own stats carry none (`cardsInEvents`). */
  cardsFromEvents?: boolean;
  /** Men an earlier read had as played whom this one no longer names (`S07.13`), as held. */
  unnamed?: readonly UnnamedMan[];
}

type FormationPlace = NonNullable<PlayerMatchRecord["formationPlace"]>;

/** One goal: its event, the side that scored it, its scorer, whether it was an own goal, and its minute. */
interface Goal {
  eventId: number;
  side: "home" | "away";
  playerId: number | null;
  ownGoal: boolean;
  minute: number | null;
}

/** A goal Sportmonks sent without the score it made, as it does for a minute while VAR checks one
 *  (Mason-Clark's for Coventry v Chelsea, 27 Dec 2026): the next reads bring it. */
export class GoalWithoutScore extends Error {}

/** The match's goals in the order the score went, each side's read off its `result` ("2-1", home
 *  first), so an own goal counts for the side it went to whichever team Sportmonks files it under.
 *  A goal with no result, a result that isn't one goal on from the last, or, at full time, goals
 *  that don't add up to the final score, throws rather than give anyone the wrong result. */
export function goalsOf(match: Pick<SportmonksMatchRead, "score" | "events">): Goal[] {
  const { fixtureCode } = match.score;
  const scored = match.events.filter((event) => GOAL_TYPES.has(event.typeId));
  const parsed = scored.map((event) => {
    const found = /^(\d+)-(\d+)$/.exec(event.result ?? "");
    if (found === null) {
      const Failure = event.result === null ? GoalWithoutScore : Error;
      throw new Failure(`${SPORTMONKS} sent goal ${event.id} in match ${fixtureCode} with result ${JSON.stringify(event.result)}`);
    }
    return { event, home: Number(found[1]), away: Number(found[2]) };
  });
  // By the score itself: two goals in one minute can come in either order.
  parsed.sort((a, b) => a.home + a.away - (b.home + b.away));
  const goals: Goal[] = [];
  let [home, away] = [0, 0];
  for (const { event, home: nextHome, away: nextAway } of parsed) {
    const side = nextHome === home + 1 && nextAway === away ? "home" : nextAway === away + 1 && nextHome === home ? "away" : null;
    if (side === null) {
      throw new Error(`${SPORTMONKS} sent goal ${event.id} in match ${fixtureCode} as ${event.result} after ${home}-${away}`);
    }
    goals.push({ eventId: event.id, side, playerId: event.playerId, ownGoal: event.typeId === SM_EVENT_TYPE.ownGoal, minute: event.minute });
    [home, away] = [nextHome, nextAway];
  }
  const { state, homeGoals, awayGoals } = match.score;
  if (state === "fullTime" && (home !== homeGoals || away !== awayGoals)) {
    throw new Error(`The goals ${SPORTMONKS} sent for match ${fixtureCode} come to ${home}-${away}, its score to ${homeGoals}-${awayGoals}`);
  }
  return goals;
}

/** The winning goal: the one that put the winners in front for good, so in a 3-1 that went 1-0,
 *  2-0, 2-1, 3-1 it is the 1-0. Null for a draw, and for an own goal (spec/07 `S07.11`). */
export function winningGoal(goals: readonly Goal[], winner: "home" | "away"): Goal | null {
  let ahead: Goal | null = null;
  let [home, away] = [0, 0];
  for (const goal of goals) {
    const wasAhead = winner === "home" ? home > away : away > home;
    if (goal.side === "home") home += 1;
    else away += 1;
    const isAhead = winner === "home" ? home > away : away > home;
    if (isAhead && !wasAhead) ahead = goal;
  }
  return ahead === null || ahead.ownGoal ? null : ahead;
}

/** The first season whose men's own stats carry their cards: 2021/22 to 2023/24 have them in the
 *  events alone (read across those seasons, 22 Dec 2026, #3446). */
const CARDS_SENT_FROM = 2024;

/** Whether the cards of a match kicked off at `kickoff` are in its events alone. */
export const cardsInEvents = (kickoff: number | null): boolean => kickoff !== null && seasonStartYear(kickoff) < CARDS_SENT_FROM;

/** How many goals each man's side let in while he was on, by his id, walking the events in the
 *  order they happened: a starter is on from kick-off, a substitute from coming on, until he goes
 *  off or is sent off. A man never on has no count. */
function concededWhileOn(match: SportmonksMatchRead, sideOf: ReadonlyMap<number, Goal["side"]>, goals: readonly Goal[]): Map<number, number> {
  const scoredBy = new Map(goals.map((goal) => [goal.eventId, goal.side]));
  const conceded = new Map(match.men.filter((man) => man.started).map((man) => [man.playerId, 0]));
  const on = new Set<number | null>(conceded.keys());
  for (const event of match.events) {
    const scorers = scoredBy.get(event.id);
    if (event.typeId === SM_EVENT_TYPE.substitution) {
      on.delete(event.relatedPlayerId);
      if (event.playerId === null) continue;
      on.add(event.playerId);
      conceded.set(event.playerId, conceded.get(event.playerId) ?? 0);
    } else if (SENT_OFF_TYPES.has(event.typeId)) {
      on.delete(event.playerId);
    } else if (scorers !== undefined) {
      for (const man of on) if (man !== null && sideOf.get(man) !== scorers) conceded.set(man, conceded.get(man)! + 1);
    }
  }
  return conceded;
}

/** One record per man in either team sheet, and at full time one for each man it no longer names
 *  whose stats can be worked out (`unnamedMen`). A man who started, or came on, played; an unused
 *  substitute did not, and has no stats (`S07.4`). Results and the winning goal are given at full
 *  time, to men who played only (`S07.12`); the clean sheet as the match goes, to a man on
 *  60 minutes with nothing let in while he was on; the half-time stats from half-time,
 *  to starters only (`S05.16`). A man has arrived once his `lineups.details` are sent (`S07.10`). Minutes sent for a man no
 *  substitution brought on are a read cut off for him, so he hasn't arrived (`S10.12`). A man on
 *  neither side, or a stat type sent twice for one man, throws. */
export function sportmonksPlayerStats(match: SportmonksMatchRead): PlayerMatchRecord[] {
  const { score, homeTeamId, awayTeamId } = match;
  const { fixtureCode } = score;
  const subs = match.events.filter((event) => event.typeId === SM_EVENT_TYPE.substitution);
  const cameOn = new Set(subs.map((event) => event.playerId));
  const wentOff = new Set(subs.map((event) => event.relatedPlayerId));
  const goals = goalsOf(match);
  const fullTime = score.state === "fullTime";
  const men = [...match.men, ...(fullTime ? unnamedMen(match.unnamed ?? [], [homeTeamId, awayTeamId], cameOn) : [])];
  const heldPlaceOf = new Map((match.unnamed ?? []).map((man) => [man.playerCode, man.formationPlace]));
  const winner = !fullTime || score.homeGoals === score.awayGoals ? null : score.homeGoals! > score.awayGoals! ? "home" : "away";
  const winnersGoal = winner === null ? null : winningGoal(goals, winner);
  const conceded = (side: "home" | "away") =>
    goals.filter((goal) => goal.side !== side && goal.minute !== null && goal.minute <= HALF_TIME_MINUTE).length;
  const sideOf = new Map(
    men.map((man): [number, Goal["side"]] => {
      const side = man.teamId === homeTeamId ? "home" : man.teamId === awayTeamId ? "away" : null;
      if (side === null) throw new Error(`${SPORTMONKS} put player ${man.playerId} in match ${fixtureCode} for team ${man.teamId}, neither side`);
      return [man.playerId, side];
    }),
  );
  const concededOn = concededWhileOn({ ...match, men }, sideOf, goals);
  const ruledAssists = assistsToAdd({ ...match, men }, match.ruledAssists);

  const placeOf = new Map([homeTeamId, awayTeamId].flatMap((teamId) => [...placesOf(match.men.filter((man) => man.started && man.teamId === teamId))]));

  return men.map((man) => {
    const side = sideOf.get(man.playerId)!;
    const played = man.started || cameOn.has(man.playerId);
    const sentOfHim = sentStats(man, fixtureCode);
    const stats = played ? sentOfHim : {};
    const workedOut = played && fullTime && man.stats.length === 0 ? toldByEvents(man, match.events, { ruledAssists: ruledAssists.get(man.playerId) ?? 0, conceded: concededOn.get(man.playerId) ?? 0 }) : null;
    if (played) {
      if (match.cardsFromEvents) Object.assign(stats, cardsOf(man.playerId, match.events));
      stats[WORKED_OUT.appearances] = 1;
      stats[WORKED_OUT.started] = man.started ? 1 : 0;
      stats[WORKED_OUT.subOn] = man.started ? 0 : 1;
      stats[WORKED_OUT.subOff] = wentOff.has(man.playerId) ? 1 : 0;
      if (workedOut !== null) Object.assign(stats, workedOut);
      // With no stats sent before full time his minutes aren't known, so only a goal let in settles
      // it: a man whose last read is kept (S07.13) keeps the clean sheet it gave him.
      const letIn = concededOn.get(man.playerId) !== 0;
      if (man.stats.length > 0 || letIn || workedOut !== null) stats[WORKED_OUT.cleanSheet] = (stats[MINUTES_STAT] ?? 0) >= CLEAN_SHEET_MINUTES && !letIn ? 1 : 0;
      // With no stats sent his own count isn't known, so his last read's assists stand (S10.12).
      const ruled = ruledAssists.get(man.playerId);
      if (man.stats.length > 0 && ruled !== undefined) stats[ASSISTS] = (stats[ASSISTS] ?? 0) + ruled;
      if (fullTime) {
        stats[WORKED_OUT.wins] = winner === side ? 1 : 0;
        stats[WORKED_OUT.draws] = winner === null ? 1 : 0;
        stats[WORKED_OUT.losses] = winner !== null && winner !== side ? 1 : 0;
        stats[WORKED_OUT.winningGoal] = winnersGoal?.playerId === man.playerId ? 1 : 0;
      }
      if (match.halfTime && man.started) {
        stats[WORKED_OUT.goalsConcededHalfTime] = conceded(side);
        stats[WORKED_OUT.cleanSheetHalfTime] = conceded(side) === 0 ? 1 : 0;
      }
    }
    const substitutionLost = !played && (sentOfHim[MINUTES_STAT] ?? 0) > 0;
    const arrived = man.stats.length > 0 && !substitutionLost;
    const formationPlace = placeOf.get(man.playerId) ?? heldPlaceOf.get(man.playerId);
    return {
      playerCode: man.playerId,
      fixtureCode,
      clubCode: man.teamId,
      started: man.started,
      played,
      arrived,
      stats,
      ...(formationPlace && { formationPlace }),
      ...(workedOut !== null && { workedOut: Object.keys(workedOut) }),
    };
  });
}

/** Where each of a side's starters lined up, by his id, the formation read off their own rows: a
 *  keeper, then 4, 2, 3 and 1, is a 4-2-3-1. This read asks for no formation, and one row unsent would
 *  draw another side's, so a side with any starter unplaced, or placed in words we can't read, has
 *  none: his points never wait on it, and the balance lab flags him (spec/14 `S14.25`). */
function placesOf(starters: readonly SportmonksMan[]): Map<number, FormationPlace> {
  const placed = starters.flatMap(({ playerId, formationField }) => {
    const at = formationField === null ? null : fieldPlace(formationField);
    return at === null ? [] : [{ playerId, ...at }];
  });
  if (placed.length === 0 || placed.length < starters.length) return new Map();
  const [, ...ahead] = [...groupedBy(placed, ({ line }) => line)].toSorted(([one], [other]) => one - other).map(([, row]) => row.length);
  const formation = ahead.join("-");
  return new Map(placed.map(({ playerId, line, place }) => [playerId, { formation, line, place }]));
}

/** The catalogue stats a man's `lineups.details` fill; a type the catalogue has no stat for is not
 *  one we keep (a match rating). */
function sentStats(man: SportmonksMan, fixtureCode: number): Record<string, number> {
  const stats: Record<string, number> = {};
  const seen = new Set<number>();
  for (const { typeId, value } of man.stats) {
    if (seen.has(typeId)) throw new Error(`${SPORTMONKS} sent stat ${typeId} twice for player ${man.playerId} in match ${fixtureCode}`);
    seen.add(typeId);
    for (const stat of STATS_BY_TYPE.get(typeId) ?? []) stats[stat] = value;
  }
  return stats;
}
