// The site's assist rules for a goal Sportmonks sends with no assister (#2811, spec/24): one set for
// every league (`S24.1`), filling only the goals the official assist leaves blank (`S24.2`), read off
// Sportmonks' text commentary (its `comments` include) by sportmonksAssistReader.ts. Each blank goal
// gets the rules' assister, or none, the rule that gave it, and whether the rules settle it or it is a
// dubious goal for the admin (`S24.12` to `S24.14`). Pure: a match's events, commentary and lineups in.

import type { Infer } from "convex/values";
import type { ruledAssist } from "../../schema";
import { commentaryReader, scoringSides, type AssistMatchRead, type CommentaryReader, type Line, type Shot } from "./sportmonksAssistReader";
import { ASSIST_RULE, type AssistRule } from "./sportmonksAssistRule";
import { GOAL_TYPES, isOwnGoal } from "./sportmonksEventStats";
import { SM_EVENT_TYPE } from "./sportmonksIds";
import { SPORTMONKS_STAT_IDS } from "./sportmonksStats";
import type { SportmonksEvent, SportmonksMan } from "./sportmonksMatch";

/** One blank goal's assist by the rules, as each match stores it. */
export type RuledAssist = Infer<typeof ruledAssist>;

const DIRECT_FREE_KICK = /\bdirect free[- ]kick\b/i;
/** What a goal event's own words say of a free kick scored directly. */
const FREE_KICK_INFO = "Free Kick";

/** Whether an event is a goal Sportmonks sent with no assister. */
const isBlankGoal = ({ typeId, relatedPlayerId }: SportmonksEvent): boolean => GOAL_TYPES.has(typeId) && relatedPlayerId === null;

/** Each goal Sportmonks sent with no assister, ruled. A goal with one keeps it, and isn't listed. */
export function blankGoalAssists(match: AssistMatchRead): RuledAssist[] {
  const read = commentaryReader(match);
  const blank = match.events.filter(isBlankGoal);
  const rulings = blank.map((goal) => {
    const side = read.scoringSide(goal);
    const line = read.goalLine(goal);
    if (goal.typeId === SM_EVENT_TYPE.penaltyGoal) return penalty(goal, side, line ?? read.placeOf(goal), read);
    if (isOwnGoal(goal)) return ownGoal(goal, side, line, read);
    return openPlay(goal, side, line, read);
  });
  return settledByStats(match, rulings, []);
}

/** `rulings` with each goal the men's own stats settle given to its man (`S24.2`), whatever the
 *  commentary says of it. `held` is the match's rulings as last stored, none on its first read: a
 *  goal already settled so stays his, which a second blank goal would otherwise put in doubt. */
export function settledByStats(match: Pick<AssistMatchRead, "events" | "men">, rulings: readonly RuledAssist[], held: readonly RuledAssist[]): RuledAssist[] {
  const assisters = statsAssisters(match, held);
  return rulings.map((one) => {
    const assisterId = assisters.get(one.eventId);
    return assisterId === undefined ? one : { eventId: one.eventId, assisterId, rule: ASSIST_RULE.statsAssist, settled: true };
  });
}

/** The man whose own stats carry the goal's (`eventId`) assist, as `settledByStats` gives it on
 *  Sportmonks' scorers and the match's stored rulings, or null. */
export const statsAssisterOf = (match: Pick<AssistMatchRead, "events" | "men"> & { ruledAssists?: readonly RuledAssist[] }, eventId: number): number | null =>
  statsAssisters(match, match.ruledAssists ?? []).get(eventId) ?? null;

/** How many assists the rules add to each man's own count from Sportmonks, by his id (`S24.15`): one
 *  for each goal ruled his, less any his count already holds that no goal event names, which are
 *  official and never counted twice (`S24.2`). Worked out afresh from each read. */
export function assistsToAdd({ events, men }: Pick<AssistMatchRead, "events" | "men">, ruledAssists: readonly RuledAssist[]): Map<number, number> {
  const named = namedAssists(events);
  const toAdd = new Map<number, number>();
  for (const man of men) {
    const goals = ruledAssists.filter((one) => one.assisterId === man.playerId).length;
    const extra = goals - unnamedAssists(man, named);
    if (extra > 0) toAdd.set(man.playerId, extra);
  }
  return toAdd;
}

function ruled(goal: SportmonksEvent, assisterId: number | null, rule: AssistRule, settled: boolean): RuledAssist {
  return { eventId: goal.id, assisterId, rule, settled };
}

/** A goal from open play: the goal line's last pass, a direct free kick's fouled man, a rebound, a
 *  team-mate's miss posted straight after the goal (Barnes for Ramsey, gameweek 3), then an obvious
 *  no-assist; else dubious, none. */
function openPlay(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: CommentaryReader): RuledAssist {
  const none = ruled(goal, null, ASSIST_RULE.none, false);
  if (line === undefined || side === null) return none;
  const passer = read.assistedBy(line, side, goal.playerId);
  if (passer !== null) return ruled(goal, passer, ASSIST_RULE.lastPass, false);
  if (goal.info === FREE_KICK_INFO || DIRECT_FREE_KICK.test(line.text)) return directFreeKick(goal, side, line, read);
  const shots = read.shotsLeadingTo(line, side);
  const [last] = shots;
  if (last !== undefined && last.man !== goal.playerId) return ruled(goal, last.man, ASSIST_RULE.rebound, false);
  if (last !== undefined) return ruled(goal, firstChanceFrom(shots, goal.playerId, side, read), ASSIST_RULE.firstChance, false);
  const miss = read.missStraightAfter(line, side);
  if (miss !== null && miss !== goal.playerId) return ruled(goal, miss, ASSIST_RULE.rebound, false);
  if (read.obviousNone(line, side, goal.playerId)) return ruled(goal, null, ASSIST_RULE.obviousNone, true);
  return none;
}

/** Who set up the scorer's own first chance (`S24.8`): the man its line names, else the team-mate whose
 *  shot it was the rebound of (Solanke for Maddison, Spurs v Bournemouth, 26 Dec 2026). */
function firstChanceFrom(shots: readonly Shot[], scorer: number | null, side: number, read: CommentaryReader): number | null {
  for (const { man, line } of shots) {
    if (man !== scorer) return man;
    const passer = read.assistedBy(line, side, scorer);
    if (passer !== null) return passer;
  }
  return null;
}

/** A penalty: the fouled man, or the man whose shot hit the hand, settled once the commentary names
 *  him (`S24.13`); the taker winning it himself gives none. A penalty it doesn't name is dubious, and
 *  the man VAR names on giving it, never its taker, has it meanwhile (`S24.31`). */
function penalty(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: CommentaryReader): RuledAssist {
  const award = line === undefined || side === null ? undefined : read.penaltyAward(line, side);
  if (award === undefined || award.man === null) {
    const named = side === null ? null : read.varPenalty(goal, side);
    return named === null || named === goal.playerId ? ruled(goal, null, ASSIST_RULE.none, false) : ruled(goal, named, ASSIST_RULE.varPenalty, false);
  }
  if (award.man === goal.playerId) return ruled(goal, null, ASSIST_RULE.takerWonIt, true);
  return ruled(goal, award.man, award.rule, true);
}

/** A free kick scored directly: the man the commentary says won it, settled (`S24.25`); one it
 *  doesn't name the winner of, or the scorer won himself, is dubious (`S24.14`). */
function directFreeKick(goal: SportmonksEvent, side: number, line: Line, read: CommentaryReader): RuledAssist {
  const fouled = read.freeKickWon(line, side);
  if (fouled === null || fouled === goal.playerId) return ruled(goal, null, ASSIST_RULE.none, false);
  return ruled(goal, fouled, ASSIST_RULE.freeKickWon, true);
}

/** An own goal: the scoring side's last shot before it, its shooter; dubious either way (`S24.14`). */
function ownGoal(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: CommentaryReader): RuledAssist {
  const [shot] = line === undefined || side === null ? [] : read.shotsLeadingTo(line, side);
  return ruled(goal, shot?.man ?? null, shot === undefined ? ASSIST_RULE.none : ASSIST_RULE.ownGoal, false);
}

/** By goal, the man whose stats carry an assist for it that no goal event names: the goal `held`
 *  already gives him, while his stats still carry it; then, where his side has one blank goal left
 *  and he alone of them an assist left, that goal, unless he scored it (Gvardiol, gameweek 4). */
function statsAssisters({ events, men }: Pick<AssistMatchRead, "events" | "men">, held: readonly RuledAssist[]): Map<number, number> {
  const scoringSide = scoringSides(men);
  const named = namedAssists(events);
  const assisters = new Map<number, number>();
  for (const side of new Set(men.map((man) => man.teamId))) {
    const goals = events.filter((event) => isBlankGoal(event) && scoringSide(event) === side);
    const left = new Map(men.filter((man) => man.teamId === side).map((man) => [man.playerId, unnamedAssists(man, named)]));
    const give = (goal: SportmonksEvent, man: number) => {
      assisters.set(goal.id, man);
      left.set(man, left.get(man)! - 1);
    };
    for (const goal of goals) {
      const his = held.find((one) => one.eventId === goal.id && one.rule === ASSIST_RULE.statsAssist)?.assisterId ?? null;
      if (his !== null && his !== goal.playerId && (left.get(his) ?? 0) > 0) give(goal, his);
    }
    const [goal, ...otherGoals] = goals.filter(({ id }) => !assisters.has(id));
    const [man, ...otherMen] = [...left].filter(([, assists]) => assists > 0).map(([playerId]) => playerId);
    if (goal !== undefined && man !== undefined && otherGoals.length === 0 && otherMen.length === 0 && man !== goal.playerId) give(goal, man);
  }
  return assisters;
}

/** How many goals name each man their assister, by his id. */
function namedAssists(events: readonly SportmonksEvent[]): Map<number, number> {
  const named = new Map<number, number>();
  for (const { typeId, relatedPlayerId } of events) {
    if (GOAL_TYPES.has(typeId) && relatedPlayerId !== null) named.set(relatedPlayerId, (named.get(relatedPlayerId) ?? 0) + 1);
  }
  return named;
}

/** The assists in a man's own stats. */
export const assistsSent = (man: SportmonksMan): number => man.stats.find((stat) => stat.typeId === SPORTMONKS_STAT_IDS.assists)?.value ?? 0;

/** Those of them no goal names him for. */
function unnamedAssists(man: SportmonksMan, named: ReadonlyMap<number, number>): number {
  return Math.max(0, assistsSent(man) - (named.get(man.playerId) ?? 0));
}
