// The site's assist rules for a goal Sportmonks sends with no assister (#2811, spec/24): one set for
// every league (`S24.1`), filling only the goals the official assist leaves blank (`S24.2`), read off
// Sportmonks' text commentary (its `comments` include, Opta's lines). Each blank goal gets the rules'
// assister, or none, the rule that gave it, and whether the rules settle it or it is a dubious goal
// for the admin (`S24.12` to `S24.14`). Pure: a match's events, commentary and lineups in.
// How the commentary is read was set by the back-test of 28 Nov 2026 (257 of 271 FPL assists, PL
// gameweeks 1 to 11, run before names were folded with fplLinks' `nameWords`; #2832 re-runs it): look back a minute from the goal line for the nearest shot line by the
// commentary's `order`, the line before the goal on a tie, skipping a shot a later corner followed.

import { SM_EVENT_TYPE } from "./sportmonksCommentary";
import { nameWords } from "./fplLinks";
import { SPORTMONKS_STAT_IDS } from "./sportmonksStats";
import type { SportmonksComment, SportmonksEvent, SportmonksMan } from "./sportmonksMatch";

/** Why a blank goal's assist went where it did. */
export const ASSIST_RULE = {
  /** A man's own stats carry an assist no goal event names (Gvardiol, gameweek 4): official. */
  statsAssist: "statsAssist",
  /** The goal line names the last pass (`S24.3`, `S24.7`). */
  lastPass: "lastPass",
  /** A team-mate's shot saved, blocked or off the woodwork, scored on the rebound (`S24.4`). */
  rebound: "rebound",
  /** The scorer's own first chance saved: whoever set it up (`S24.8`). */
  firstChance: "firstChance",
  /** The fouled man of a penalty (`S24.5`). */
  penaltyWon: "penaltyWon",
  /** The man whose shot hit the hand for a penalty (`S24.6`). */
  handball: "handball",
  /** The fouled man of a free kick scored directly (`S24.25`). */
  freeKickWon: "freeKickWon",
  /** The taker won the penalty himself: no assist (`S24.10`). */
  takerWonIt: "takerWonIt",
  /** A team-mate's cross or shot turned in by an opponent (`S24.11`). */
  ownGoal: "ownGoal",
  /** An opponent's mistake, or the scorer winning the ball himself: obviously no assist (`S24.13`). */
  obviousNone: "obviousNone",
  /** Nothing in the commentary gives one, as a flick-on or a real clearance (`S24.7`, `S24.9`). */
  none: "none",
} as const;
export type AssistRule = (typeof ASSIST_RULE)[keyof typeof ASSIST_RULE];

/** One blank goal's assist by the rules. */
export interface RuledAssist {
  /** The goal's Sportmonks event id. */
  eventId: number;
  assisterId: number | null;
  rule: AssistRule;
  /** Settled by the rules alone (`S24.13`); otherwise a dubious goal (`S24.14`). */
  settled: boolean;
}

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
const SHOT_LINE = [/^Attempt (?:saved|blocked)\. (.+?) \(([^)]+)\)/, /^(.+?) \(([^)]+)\) hits the (?:left post|right post|post|bar|crossbar)\b/];
const MISS_LINE = /^Attempt missed\. (.+?) \(([^)]+)\)/;
const CORNER_LINE = /^Corner, /;
const PENALTY_WON_LINE = /^Penalty ([^.]+)\. (.+?) draws a foul in the penalty area/;
const DIRECT_FREE_KICK = /\bfrom a direct free kick\b/;
const FREE_KICK_WON_LINE = /^(.+?) \(([^)]+)\) wins a free kick\b/;
const HANDBALL_LINE = /^Penalty conceded by (.+?) \(([^)]+)\) with a hand ball/;
const ASSISTED_BY = /Assisted by (.+?)(?= with | following |\.\s*$|\. |$)/;
const MISTAKE = /\b(?:error|mistake|slips|loses possession|poor pass|bad pass)\b/i;
const WINS_BALL = /\b(?:wins the ball|wins possession|dispossesses|intercepts)\b/i;
/** A name's words as fplLinks folds them, an apostrophe dropped rather than split on, so "O'Brien"
 *  and "O’Brien" are one surname, never "Brien". */
const wordsOf = (name: string): string[] => nameWords(name.replace(/['’]/g, ""));
const GOAL_TYPES: ReadonlySet<number> = new Set([SM_EVENT_TYPE.goal, SM_EVENT_TYPE.penaltyGoal, SM_EVENT_TYPE.ownGoal]);

/** Each goal Sportmonks sent with no assister, ruled. A goal with one keeps it, and isn't listed. */
export function blankGoalAssists(match: AssistMatchRead): RuledAssist[] {
  const read = reader(match);
  const blank = match.events.filter((event) => GOAL_TYPES.has(event.typeId) && event.relatedPlayerId === null);
  const statsAssister = statsAssisters(match, blank, read);
  return blank.map((goal) => {
    const side = read.scoringSide(goal);
    const fromStats = side === null ? undefined : statsAssister.get(side);
    if (fromStats !== undefined) return ruled(goal, fromStats, ASSIST_RULE.statsAssist, true);
    const line = read.goalLine(goal);
    if (goal.typeId === SM_EVENT_TYPE.penaltyGoal) return penalty(goal, side, line, read);
    if (goal.typeId === SM_EVENT_TYPE.ownGoal) return ownGoal(goal, side, line, read);
    return openPlay(goal, side, line, read);
  });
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
  if (DIRECT_FREE_KICK.test(line.text)) return directFreeKick(goal, side, line, read);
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

/** By side, the one man whose stats carry an assist no goal event names, where his side has one
 *  blank goal he didn't score himself: that goal is his (Gvardiol, gameweek 4). */
function statsAssisters(match: AssistMatchRead, blank: readonly SportmonksEvent[], read: Reader): Map<number, number> {
  const named = new Map<number, number>();
  for (const event of match.events) {
    if (GOAL_TYPES.has(event.typeId) && event.relatedPlayerId !== null) named.set(event.relatedPlayerId, (named.get(event.relatedPlayerId) ?? 0) + 1);
  }
  const bySide = new Map<number, number>();
  for (const side of new Set(match.men.map((man) => man.teamId))) {
    const goals = blank.filter((goal) => read.scoringSide(goal) === side);
    const surplus = match.men.filter((man) => man.teamId === side && statAssists(man) > (named.get(man.playerId) ?? 0));
    const [man] = surplus;
    if (goals.length === 1 && surplus.length === 1 && man !== undefined && man.playerId !== goals[0]?.playerId) bySide.set(side, man.playerId);
  }
  return bySide;
}

function statAssists(man: SportmonksMan): number {
  return man.stats.find((stat) => stat.typeId === SPORTMONKS_STAT_IDS.assists)?.value ?? 0;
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
  const sideOf = new Map(match.men.map((man) => [man.playerId, man.teamId]));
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
  const shotOf = (line: Line) => SHOT_LINE.map((pattern) => manOf(pattern.exec(line.text))).find((found) => found !== null) ?? null;
  const within = (line: Line, from: Line, minutes: number) => line.clock >= from.clock - minutes && line.clock <= from.clock;

  return {
    /** The side the goal counts for: an own goal's is the other side to its scorer's. */
    scoringSide(goal: SportmonksEvent): number | null {
      if (goal.typeId !== SM_EVENT_TYPE.ownGoal) return goal.teamId;
      const own = goal.playerId === null ? undefined : sideOf.get(goal.playerId);
      return sides.find((side) => side !== own) ?? null;
    },
    /** The goal's own line: a goal line in its minute naming its scorer, else the only one there. */
    goalLine(goal: SportmonksEvent): Line | undefined {
      const clock = (goal.minute ?? 0) + (goal.extraMinute ?? 0);
      const there = lines.filter((line) => goalLines.has(line.order) && line.clock === clock);
      const scorer = there.find((line) => manOf(GOAL_LINE.exec(line.text) ?? OWN_GOAL_LINE.exec(line.text))?.man === goal.playerId);
      return scorer ?? (there.length === 1 ? there[0] : undefined);
    },
    /** The team-mate a line's "Assisted by" names, never the scorer himself. */
    assistedBy(line: Line, side: number, scorer: number | null): number | null {
      const name = ASSISTED_BY.exec(line.text)?.[1];
      const man = name === undefined ? null : manNamed(name, side);
      return man === scorer ? null : man;
    },
    /** The side's shot nearest the goal line by `order` within the lookback, the line before the
     *  goal on a tie; a shot a corner followed before the goal is skipped. */
    nearestShot(goal: Line, side: number): { man: number | null; line: Line } | undefined {
      let best: { man: number | null; line: Line; gap: number } | undefined;
      for (const line of lines) {
        if (line.order === goal.order || !within(line, goal, SHOT_LOOKBACK_MINUTES)) continue;
        const shot = shotOf(line);
        if (shot === null || shot.side !== side || shot.man === null) continue;
        if (lines.some((corner) => CORNER_LINE.test(corner.text) && corner.order > line.order && corner.order < goal.order)) continue;
        const gap = Math.abs(line.order - goal.order);
        if (best === undefined || gap < best.gap || (gap === best.gap && line.order < goal.order)) best = { man: shot.man, line, gap };
      }
      return best;
    },
    /** A team-mate's miss posted straight after the goal line, in its minute. */
    missStraightAfter(goal: Line, side: number): number | null {
      const next = lines.find((line) => line.order > goal.order);
      const miss = next !== undefined && next.clock === goal.clock ? manOf(MISS_LINE.exec(next.text)) : null;
      return miss !== null && miss.side === side ? miss.man : null;
    },
    /** The penalty's award before the goal line: the fouled man, or the shooter whose shot hit the
     *  hand (his shot the side's nearest before the handball line). */
    penaltyAward(goal: Line, side: number): { man: number | null; rule: AssistRule } | undefined {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, PENALTY_LOOKBACK_MINUTES)).reverse();
      for (const line of before) {
        const won = PENALTY_WON_LINE.exec(line.text);
        if (won !== null && sideNamed(won[1]!) === side) return { man: manNamed(won[2]!, side), rule: ASSIST_RULE.penaltyWon };
        if (HANDBALL_LINE.test(line.text)) {
          const shot = before.find((one) => one.order < line.order && within(one, line, SHOT_LOOKBACK_MINUTES) && shotOf(one)?.side === side);
          return { man: shot === undefined ? null : shotOf(shot)!.man, rule: ASSIST_RULE.handball };
        }
      }
      return undefined;
    },
    /** The side's man who last won a free kick before the goal line. */
    freeKickWon(goal: Line, side: number): number | null {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, FREE_KICK_LOOKBACK_MINUTES)).reverse();
      const won = before.map((line) => manOf(FREE_KICK_WON_LINE.exec(line.text))).find((found) => found !== null && found.side === side);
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
