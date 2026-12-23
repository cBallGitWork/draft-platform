// The site's assist rules for a goal Sportmonks sends with no assister (#2811, spec/24): one set for
// every league (`S24.1`), filling only the goals the official assist leaves blank (`S24.2`), read off
// Sportmonks' text commentary (its `comments` include, Opta's lines). Each blank goal gets the rules'
// assister, or none, the rule that gave it, and whether the rules settle it or it is a dubious goal
// for the admin (`S24.12` to `S24.14`). Pure: a match's events, commentary and lineups in.
// How the commentary is read was set by the back-test of 28 Nov 2026 (257 of 271 FPL assists, PL
// gameweeks 1 to 11, run before names were folded with `nameWords`; #2832 re-runs it): look back a minute from the goal line for the nearest shot line by the
// commentary's `order`, the line before the goal on a tie, skipping a shot a later corner followed.
// Each line is read in Opta's words first, then in Sportmonks' loose ones (sportmonksLooseLines.ts),
// which nearly every match came in by 23 Dec 2026.

import type { Infer } from "convex/values";
import type { ruledAssist } from "../../schema";
import { nameWords } from "../../shared/foldedLetters";
import { FEED_TYPE } from "../commentary";
import { ASSIST_RULE, type AssistRule } from "./sportmonksAssistRule";
import { SM_EVENT_TYPE } from "./sportmonksIds";
import { FREE_KICK_WON_LINE, MISS_LINE, WOODWORK_LINE } from "./sportmonksCommentLines";
import { firstNamed, looseAssister, looseLine, type LooseLine } from "./sportmonksLooseLines";
import { SPORTMONKS_STAT_IDS } from "./sportmonksStats";
import type { SportmonksComment, SportmonksEvent, SportmonksMan } from "./sportmonksMatch";

/** One blank goal's assist by the rules, as each match stores it. */
export type RuledAssist = Infer<typeof ruledAssist>;

/** What the rules read of one match. */
export interface AssistMatchRead {
  events: readonly SportmonksEvent[];
  comments: readonly SportmonksComment[];
  men: readonly SportmonksMan[];
  /** Each man's name, by his Sportmonks id, as the commentary names him. */
  nameById: ReadonlyMap<number, string>;
  /** Each side's name, by its Sportmonks id. */
  teamNameById: ReadonlyMap<number, string>;
}

/** How far before the goal line a shot can be its first chance. */
const SHOT_LOOKBACK_MINUTES = 1;
/** How far before the goal line a penalty's award can be, a VAR check included. */
const PENALTY_LOOKBACK_MINUTES = 5;
/** How far before the goal line a direct free kick's foul can be, the wall's wait included. */
const FREE_KICK_LOOKBACK_MINUTES = 3;

const GOAL_LINE = /^Goal!.*?\d+, .*?\d+\. (.+?) \(([^)]+)\)/;
const OWN_GOAL_LINE = /^Own Goal by (.+?) \(([^)]+)\)/;
const SHOT_LINE = [/^Attempt (?:saved|blocked)\. (.+?) \(([^)]+)\)/, WOODWORK_LINE];
const CORNER_LINE = /^Corner, /;
const PENALTY_WON_LINE = /^Penalty ([^.]+)\. (.+?) draws a foul in the penalty area/;
const DIRECT_FREE_KICK = /\bdirect free[- ]kick\b/i;
/** What a goal event's own words say of a free kick scored directly. */
const FREE_KICK_INFO = "Free Kick";
/** The loose lines' shots a rebound can follow: on target, blocked or off the woodwork. */
const LOOSE_SHOTS: ReadonlySet<string> = new Set([FEED_TYPE.attemptSaved, FEED_TYPE.attemptBlocked, FEED_TYPE.post]);
const HANDBALL_LINE = /^Penalty conceded by (.+?) \(([^)]+)\) with a hand ball/;
const ASSISTED_BY = /Assisted by (.+?)(?= with | following |\.\s*$|\. |$)/;
const MISTAKE = /\b(?:error|mistake|slips|loses possession|poor pass|bad pass)\b/i;
const WINS_BALL = /\b(?:wins the ball|wins possession|dispossesses|intercepts)\b/i;
/** A name's words as `nameWords` folds them, an apostrophe dropped rather than split on, so "O'Brien"
 *  and "O’Brien" are one surname, never "Brien". */
const wordsOf = (name: string): string[] => nameWords(name.replace(/['’]/g, ""));
const GOAL_TYPES: ReadonlySet<number> = new Set([SM_EVENT_TYPE.goal, SM_EVENT_TYPE.penaltyGoal, SM_EVENT_TYPE.ownGoal]);

/** Whether an event is a goal Sportmonks sent with no assister. */
const isBlankGoal = ({ typeId, relatedPlayerId }: SportmonksEvent): boolean => GOAL_TYPES.has(typeId) && relatedPlayerId === null;

/** Each goal Sportmonks sent with no assister, ruled. A goal with one keeps it, and isn't listed. */
export function blankGoalAssists(match: AssistMatchRead): RuledAssist[] {
  const read = reader(match);
  const blank = match.events.filter(isBlankGoal);
  const rulings = blank.map((goal) => {
    const side = read.scoringSide(goal);
    const line = read.goalLine(goal);
    if (goal.typeId === SM_EVENT_TYPE.penaltyGoal) return penalty(goal, side, line, read);
    if (goal.typeId === SM_EVENT_TYPE.ownGoal) return ownGoal(goal, side, line, read);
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
function openPlay(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: Reader): RuledAssist {
  const none = ruled(goal, null, ASSIST_RULE.none, false);
  if (line === undefined || side === null) return none;
  const passer = read.assistedBy(line, side, goal.playerId);
  if (passer !== null) return ruled(goal, passer, ASSIST_RULE.lastPass, false);
  if (goal.info === FREE_KICK_INFO || DIRECT_FREE_KICK.test(line.text)) return directFreeKick(goal, side, line, read);
  const shot = read.nearestShot(line, side);
  if (shot !== undefined && shot.man !== goal.playerId) return ruled(goal, shot.man, ASSIST_RULE.rebound, false);
  if (shot !== undefined) return ruled(goal, read.assistedBy(shot.line, side, goal.playerId), ASSIST_RULE.firstChance, false);
  const miss = read.missStraightAfter(line, side);
  if (miss !== null && miss !== goal.playerId) return ruled(goal, miss, ASSIST_RULE.rebound, false);
  if (read.obviousNone(line, side, goal.playerId)) return ruled(goal, null, ASSIST_RULE.obviousNone, true);
  return none;
}

/** A penalty: the fouled man, or the man whose shot hit the hand, settled once the commentary names
 *  him (`S24.13`); the taker winning it himself gives none. A penalty it doesn't name is dubious. */
function penalty(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: Reader): RuledAssist {
  const award = line === undefined || side === null ? undefined : read.penaltyAward(line, side);
  if (award === undefined || award.man === null) return ruled(goal, null, ASSIST_RULE.none, false);
  if (award.man === goal.playerId) return ruled(goal, null, ASSIST_RULE.takerWonIt, true);
  return ruled(goal, award.man, award.rule, true);
}

/** A free kick scored directly: the man the commentary says won it, settled (`S24.25`); one it
 *  doesn't name the winner of, or the scorer won himself, is dubious (`S24.14`). */
function directFreeKick(goal: SportmonksEvent, side: number, line: Line, read: Reader): RuledAssist {
  const fouled = read.freeKickWon(line, side);
  if (fouled === null || fouled === goal.playerId) return ruled(goal, null, ASSIST_RULE.none, false);
  return ruled(goal, fouled, ASSIST_RULE.freeKickWon, true);
}

/** An own goal: the scoring side's nearest shot, its shooter; dubious either way (`S24.14`). */
function ownGoal(goal: SportmonksEvent, side: number | null, line: Line | undefined, read: Reader): RuledAssist {
  const shot = line === undefined || side === null ? undefined : read.nearestShot(line, side);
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

/** The side a goal counts for, among `men`'s two: an own goal's is the other side to its scorer's. */
function scoringSides(men: readonly SportmonksMan[]): (goal: SportmonksEvent) => number | null {
  const sideOf = new Map(men.map((man) => [man.playerId, man.teamId]));
  const sides = [...new Set(sideOf.values())];
  return (goal) => {
    if (goal.typeId !== SM_EVENT_TYPE.ownGoal) return goal.teamId;
    const own = goal.playerId === null ? undefined : sideOf.get(goal.playerId);
    return sides.find((side) => side !== own) ?? null;
  };
}

/** How many goals name each man their assister, by his id. */
function namedAssists(events: readonly SportmonksEvent[]): Map<number, number> {
  const named = new Map<number, number>();
  for (const { typeId, relatedPlayerId } of events) {
    if (GOAL_TYPES.has(typeId) && relatedPlayerId !== null) named.set(relatedPlayerId, (named.get(relatedPlayerId) ?? 0) + 1);
  }
  return named;
}

/** The assists in a man's own stats that no goal names him for. */
function unnamedAssists(man: SportmonksMan, named: ReadonlyMap<number, number>): number {
  const inStats = man.stats.find((stat) => stat.typeId === SPORTMONKS_STAT_IDS.assists)?.value ?? 0;
  return Math.max(0, inStats - (named.get(man.playerId) ?? 0));
}

/** One commentary line, its clock a single number (45+2' is 47). */
interface Line {
  order: number;
  clock: number;
  text: string;
}

type Reader = ReturnType<typeof reader>;

/** The match's commentary, read for one goal at a time, each name matched to a man in its lineups. */
function reader(match: AssistMatchRead) {
  const lines: Line[] = match.comments
    .filter((comment) => comment.minute !== null && comment.order !== null)
    .map((comment) => ({ order: comment.order!, clock: comment.minute! + (comment.extraMinute ?? 0), text: comment.comment }))
    .sort((a, b) => a.order - b.order);
  const goalLines = new Set(match.comments.filter((comment) => comment.isGoal).map((comment) => comment.order));
  const sides = [...new Set(match.men.map((man) => man.teamId))];

  /** The side a commentary team name means: Sportmonks' name holding all its words ("Bournemouth"
   *  for "AFC Bournemouth"). */
  const sideNamed = (team: string): number | undefined => {
    const words = wordsOf(team);
    return sides.find((side) => {
      const name = new Set(wordsOf(match.teamNameById.get(side) ?? ""));
      return words.length > 0 && words.every((word) => name.has(word));
    });
  };
  /** The man a commentary name means: his exact name, then, on his side, his surname. */
  const manNamed = (name: string, side: number | undefined): number | null => {
    const men = match.men.filter((man) => side === undefined || man.teamId === side);
    const exact = men.filter((man) => match.nameById.get(man.playerId) === name);
    if (exact.length === 1) return exact[0]!.playerId;
    if (side === undefined) return null;
    const surname = wordsOf(name).at(-1);
    const bySurname = men.filter((man) => wordsOf(match.nameById.get(man.playerId) ?? "").at(-1) === surname);
    return bySurname.length === 1 ? bySurname[0]!.playerId : null;
  };
  /** The man a "Name (Team)" match names, with his side. */
  const manOf = (found: RegExpExecArray | null): { man: number | null; side: number | undefined } | null => {
    if (found === null) return null;
    const side = sideNamed(found[2]!);
    return { man: manNamed(found[1]!, side), side };
  };
  const sideOfMan = new Map(match.men.map((man) => [man.playerId, man.teamId]));
  const readLoosely = new Map<Line, LooseLine | null>();
  /** What a line in loose words says; null for one told elsewhere, or that says nothing known. */
  const loose = (line: Line): LooseLine | null => {
    let said = readLoosely.get(line);
    if (said === undefined) {
      const read = looseLine(line.text, match.nameById);
      said = read === "told" ? null : read;
      readLoosely.set(line, said);
    }
    return said;
  };
  /** The man a loose line of this kind is about, with his side. */
  const looseMan = (line: Line, isKind: (type: string) => boolean): { man: number; side: number | undefined } | null => {
    const said = loose(line);
    return said === null || said.man === null || !isKind(said.type) ? null : { man: said.man, side: sideOfMan.get(said.man) };
  };
  const shotOf = (line: Line) => SHOT_LINE.map((pattern) => manOf(pattern.exec(line.text))).find((found) => found !== null) ?? looseMan(line, (type) => LOOSE_SHOTS.has(type));
  const isCorner = (line: Line) => CORNER_LINE.test(line.text) || loose(line)?.type === FEED_TYPE.corner;
  const within = (line: Line, from: Line, minutes: number) => line.clock >= from.clock - minutes && line.clock <= from.clock;

  return {
    scoringSide: scoringSides(match.men),
    /** The goal's own line: a goal line in its minute naming its scorer, else the only one there. */
    goalLine(goal: SportmonksEvent): Line | undefined {
      const clock = (goal.minute ?? 0) + (goal.extraMinute ?? 0);
      const there = lines.filter((line) => goalLines.has(line.order) && line.clock === clock);
      const scorer = there.find((line) => manOf(GOAL_LINE.exec(line.text) ?? OWN_GOAL_LINE.exec(line.text))?.man === goal.playerId);
      return scorer ?? (there.length === 1 ? there[0] : there.find((line) => firstNamed(line.text, match.nameById) === goal.playerId));
    },
    /** The team-mate a line says set it up, never the scorer himself. */
    assistedBy(line: Line, side: number, scorer: number | null): number | null {
      const name = ASSISTED_BY.exec(line.text)?.[1];
      if (name !== undefined) {
        const man = manNamed(name, side);
        return man === scorer ? null : man;
      }
      const man = looseAssister(line.text, match.nameById);
      return man === null || man === scorer || sideOfMan.get(man) !== side ? null : man;
    },
    /** The side's shot nearest the goal line by `order` within the lookback, the line before the
     *  goal on a tie; a shot a corner followed before the goal is skipped. */
    nearestShot(goal: Line, side: number): { man: number | null; line: Line } | undefined {
      let best: { man: number | null; line: Line; gap: number } | undefined;
      for (const line of lines) {
        if (line.order === goal.order || !within(line, goal, SHOT_LOOKBACK_MINUTES)) continue;
        const shot = shotOf(line);
        if (shot === null || shot.side !== side || shot.man === null) continue;
        if (lines.some((corner) => isCorner(corner) && corner.order > line.order && corner.order < goal.order)) continue;
        const gap = Math.abs(line.order - goal.order);
        if (best === undefined || gap < best.gap || (gap === best.gap && line.order < goal.order)) best = { man: shot.man, line, gap };
      }
      return best;
    },
    /** A team-mate's miss posted straight after the goal line, in its minute. */
    missStraightAfter(goal: Line, side: number): number | null {
      const next = lines.find((line) => line.order > goal.order);
      const miss = next !== undefined && next.clock === goal.clock ? (manOf(MISS_LINE.exec(next.text)) ?? looseMan(next, (type) => type === FEED_TYPE.miss)) : null;
      return miss !== null && miss.side === side ? miss.man : null;
    },
    /** The penalty's award before the goal line: the fouled man, or the shooter whose shot hit the
     *  hand (his shot the side's nearest before the handball line). */
    penaltyAward(goal: Line, side: number): { man: number | null; rule: AssistRule } | undefined {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, PENALTY_LOOKBACK_MINUTES)).reverse();
      for (const line of before) {
        const won = PENALTY_WON_LINE.exec(line.text);
        if (won !== null && sideNamed(won[1]!) === side) return { man: manNamed(won[2]!, side), rule: ASSIST_RULE.penaltyWon };
        const fouled = looseMan(line, (type) => type === FEED_TYPE.penaltyWon);
        if (fouled !== null && fouled.side === side) return { man: fouled.man, rule: ASSIST_RULE.penaltyWon };
        const given = loose(line);
        if (HANDBALL_LINE.test(line.text) || (given?.type === FEED_TYPE.penaltyLost && given.handball)) {
          const shot = before.find((one) => one.order < line.order && within(one, line, SHOT_LOOKBACK_MINUTES) && shotOf(one)?.side === side);
          return { man: shot === undefined ? null : shotOf(shot)!.man, rule: ASSIST_RULE.handball };
        }
      }
      return undefined;
    },
    /** The side's man who last won a free kick before the goal line. */
    freeKickWon(goal: Line, side: number): number | null {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, FREE_KICK_LOOKBACK_MINUTES)).reverse();
      const won = before.map((line) => manOf(FREE_KICK_WON_LINE.exec(line.text)) ?? looseMan(line, (type) => type === FEED_TYPE.freeKickWon)).find((found) => found !== null && found.side === side);
      return won?.man ?? null;
    },
    /** Whether the lines before the goal show an opponent's mistake, or the scorer winning the ball. */
    obviousNone(goal: Line, side: number, scorer: number | null): boolean {
      return lines.some((line) => {
        if (line.order > goal.order || !within(line, goal, SHOT_LOOKBACK_MINUTES)) return false;
        const named = [...line.text.matchAll(/([^.,]+?) \(([^)]+)\)/g)].map((found) => {
          const its = sideNamed(found[2]!);
          return { side: its, man: manNamed(found[1]!.trim(), its) };
        });
        const opponentErred = MISTAKE.test(line.text) && named.some((one) => one.side !== undefined && one.side !== side);
        const scorerWon = WINS_BALL.test(line.text) && named.some((one) => one.man !== null && one.man === scorer);
        return opponentErred || scorerWon;
      });
    },
  };
}
