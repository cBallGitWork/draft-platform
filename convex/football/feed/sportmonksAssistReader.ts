// Sportmonks' text commentary read for one goal at a time, for the assist rules (sportmonksAssists.ts,
// spec/24): the goal's own line, the shots, corners, fouls and penalties round it, and the man each
// names, matched to the match's lineups. Pure.
// How it is read was set by the back-test of 28 Nov 2026, on Opta's lines alone (257 of 271 FPL
// assists, PL gameweeks 1 to 11, run before names were folded with `nameWords`): look back a minute from
// the goal line for the nearest shot line by the commentary's `order`, the line before the goal on a tie,
// skipping a shot a later corner, or since #4423 any restart, followed. A scramble posted under its
// goal gives its last shot, set by the 271 matches played by 26 Dec 2026. Each line is read in Opta's
// words first, then in Sportmonks' loose ones (sportmonksLooseLines.ts).

import { nameWords } from "../../shared/foldedLetters";
import { halfOf } from "../../shared/time";
import { FEED_TYPE } from "../matches/commentary";
import { ASSIST_RULE, type AssistRule } from "./sportmonksAssistRule";
import { commentKind, FREE_KICK_WON_LINE, MISS_LINE, WOODWORK_LINE } from "./sportmonksCommentLines";
import { GOAL_TYPES } from "./sportmonksEventStats";
import { SM_EVENT_TYPE, VAR_PENALTY_GIVEN } from "./sportmonksIds";
import { firstNamed, looseAssister, looseReader, saysGoal } from "./sportmonksLooseLines";
import type { SportmonksComment, SportmonksEvent, SportmonksMan } from "./sportmonksMatch";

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

/** How far from the goal's own minute its line can be. */
const GOAL_LINE_MINUTES = 1;

const GOAL_LINE = /^Goal!.*?\d+, .*?\d+\. (.+?) \(([^)]+)\)/;
const OWN_GOAL_LINE = /^Own Goal by (.+?) \(([^)]+)\)/;
const SHOT_LINE = [/^Attempt (?:saved|blocked)\. (.+?) \(([^)]+)\)/, WOODWORK_LINE];
const CORNER_LINE = /^Corner, /;
const PENALTY_WON_LINE = /^Penalty ([^.]+)\. (.+?) draws a foul in the penalty area/;
/** The loose lines' shots a rebound can follow: on target, blocked or off the woodwork. */
const LOOSE_SHOTS: ReadonlySet<string> = new Set([FEED_TYPE.attemptSaved, FEED_TYPE.attemptBlocked, FEED_TYPE.post]);
/** The lines after which play restarts, a corner's apart: an offside, a foul or handball, a free kick. */
const RESTARTS: ReadonlySet<string> = new Set([FEED_TYPE.offside, FEED_TYPE.freeKickLost, FEED_TYPE.freeKickWon]);
const HANDBALL_LINE = /^Penalty conceded by (.+?) \(([^)]+)\) with a hand ball/;
const HANDBALL_FOUL_LINE = /^(?:Handball|Hand ball) by (.+?) \(([^)]+)\)/;
const ASSISTED_BY = /Assisted by (.+?)(?= with | following |\.\s*$|\. |$)/;
const MISTAKE = /\b(?:error|mistake|slips|loses possession|poor pass|bad pass)\b/i;
const WINS_BALL = /\b(?:wins the ball|wins possession|dispossesses|intercepts)\b/i;
/** A name's words as `nameWords` folds them, an apostrophe dropped rather than split on, so "O'Brien"
 *  and "O’Brien" are one surname, never "Brien". */
const wordsOf = (name: string): string[] => nameWords(name.replace(/['’]/g, ""));

/** The side a goal counts for, among `men`'s two: an own goal's is the other side to its scorer's. */
export function scoringSides(men: readonly SportmonksMan[]): (goal: SportmonksEvent) => number | null {
  const sideOf = new Map(men.map((man) => [man.playerId, man.teamId]));
  const sides = [...new Set(sideOf.values())];
  return (goal) => {
    if (goal.typeId !== SM_EVENT_TYPE.ownGoal) return goal.teamId;
    const own = goal.playerId === null ? undefined : sideOf.get(goal.playerId);
    return sides.find((side) => side !== own) ?? null;
  };
}

/** One commentary line, its clock a single number (45+2' is 47), and its half, as a clock alone can't
 *  tell 45+2' from 47'. */
export interface Line {
  /** Sportmonks' own number for it, counted up as lines are posted. */
  id: number;
  order: number;
  clock: number;
  half: 1 | 2;
  text: string;
}

/** A side's shot, and the line that tells it. */
export interface Shot {
  man: number;
  line: Line;
}

export type CommentaryReader = ReturnType<typeof commentaryReader>;

const clockOf = ({ minute, extraMinute }: SportmonksEvent): number => (minute ?? 0) + (extraMinute ?? 0);
const halfOfEvent = ({ minute }: SportmonksEvent) => halfOf(minute ?? 0);

/** The match's commentary, read for one goal at a time, each name matched to a man in its lineups. */
export function commentaryReader(match: AssistMatchRead) {
  const lines: Line[] = match.comments
    .filter((comment) => comment.minute !== null && comment.order !== null)
    .map((comment) => ({ id: comment.id, order: comment.order!, clock: comment.minute! + (comment.extraMinute ?? 0), half: halfOf(comment.minute!), text: comment.comment }))
    .sort((a, b) => a.order - b.order);
  const goalLines = new Set(match.comments.filter((comment) => comment.isGoal).map((comment) => comment.order));
  const sides = [...new Set(match.men.map((man) => man.teamId))];
  const oneGoal = match.events.filter((event) => GOAL_TYPES.has(event.typeId)).length === 1;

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
  const loose = looseReader(match.nameById);
  /** The man a loose line of this kind is about, with his side. */
  const looseMan = (line: Line, isKind: (type: string) => boolean): { man: number; side: number | undefined } | null => {
    const said = loose(line.text);
    return said === null || said.man === null || !isKind(said.type) ? null : { man: said.man, side: sideOfMan.get(said.man) };
  };
  const shotOf = (line: Line) => SHOT_LINE.map((pattern) => manOf(pattern.exec(line.text))).find((found) => found !== null) ?? looseMan(line, (type) => LOOSE_SHOTS.has(type));
  const isCorner = (line: Line) => CORNER_LINE.test(line.text) || loose(line.text)?.type === FEED_TYPE.corner;
  /** The side a line says gave away a free kick for a handball, where it says one. */
  const handballBy = (line: Line): number | undefined => {
    const opta = manOf(HANDBALL_FOUL_LINE.exec(line.text));
    if (opta !== null) return opta.side;
    const said = loose(line.text);
    return said?.type === FEED_TYPE.freeKickLost && said.handball && said.man !== null ? sideOfMan.get(said.man) : undefined;
  };
  const missOf = (line: Line) => manOf(MISS_LINE.exec(line.text)) ?? looseMan(line, (type) => type === FEED_TYPE.miss);
  const isGoalLine = (line: Line) => goalLines.has(line.order) || saysGoal(line.text);
  const optaScorer = (line: Line) => manOf(GOAL_LINE.exec(line.text) ?? OWN_GOAL_LINE.exec(line.text))?.man;
  const scorerOf = (line: Line): number | null => optaScorer(line) ?? firstNamed(line.text, match.nameById);
  /** A goal line for another goal, never a second line for `goal`'s naming no one or its scorer (#4501). */
  const isAnotherGoal = (line: Line, goal: Line | undefined) => isGoalLine(line) && (goal === undefined || ![null, scorerOf(goal)].includes(scorerOf(line)));
  /** Whether play stopped and restarted at a line, so a shot before it never led to the side's goal
   *  after it (`S24.4`, "then scored on the rebound"): a corner, an offside, a foul or handball, a free
   *  kick, the other side's shot, or another goal than `goal`. */
  const stopsPlay = (line: Line, side: number, goal?: Line): boolean => {
    if (isCorner(line) || isAnotherGoal(line, goal)) return true;
    const opta = commentKind(line.text);
    const type = opta !== null && opta !== "told" ? opta.type : loose(line.text)?.type;
    if (type !== undefined && RESTARTS.has(type)) return true;
    const attempt = shotOf(line) ?? missOf(line);
    return attempt?.side !== undefined && attempt.side !== side;
  };
  /** Lines latest first, back to the last time play stopped (`stopsPlay`): a shot before it led to nothing after it. */
  const sincePlayStopped = (latestFirst: readonly Line[], side: number, goal?: Line): readonly Line[] => {
    const stop = latestFirst.findIndex((line) => stopsPlay(line, side, goal));
    return stop === -1 ? latestFirst : latestFirst.slice(0, stop);
  };
  /** A line in `from`'s half at its clock: a shot on 45+1' never leads to a goal on 47', nor one on 47'
   *  to a goal on 45+2'. */
  const at = (line: Line, from: Line) => line.half === from.half && line.clock === from.clock;
  const within = (line: Line, from: Line, minutes: number) => line.half === from.half && line.clock >= from.clock - minutes && line.clock <= from.clock;

  const shotsIn = (some: readonly Line[], side: number): Shot[] =>
    some.flatMap((line) => {
      const shot = shotOf(line);
      return shot === null || shot.side !== side || shot.man === null ? [] : [{ man: shot.man, line }];
    });
  /** The side's shots posted under a goal line in its minute that came before the goal, latest first,
   *  back to the last stop before the goal (`stopsPlay`). The goal's own shot, where it is posted too,
   *  ends them; else a shot posted nearer the next line than the shot before it came after the goal
   *  (Mainoo's, Manchester United v Ipswich Town, gameweek 2). */
  const scrambleUnder = (goal: Line, side: number): Shot[] => {
    const under = lines.filter((line) => line.order > goal.order && at(line, goal));
    const scored = under.findIndex(isGoalLine);
    const shots = shotsIn(scored === -1 ? under : under.slice(0, scored), side);
    const later = shots.findIndex(({ line }, at) => {
      const next = lines.find((one) => one.order > line.order);
      return at > 0 && scored === -1 && next !== undefined && line.id - shots[at - 1]!.line.id > next.id - line.id;
    });
    const led = later === -1 ? shots : shots.slice(0, later);
    const last = led.at(-1);
    if (last === undefined) return [];
    const scoredAt = scored === -1 ? last.line.order : under[scored]!.order;
    const stop = under.findLast((line) => line.order < scoredAt && stopsPlay(line, side));
    return led.filter(({ line }) => stop === undefined || line.order > stop.order).reverse();
  };

  return {
    scoringSide: scoringSides(match.men),
    /** The goal's own line: a goal line in its minute naming its scorer, else the only one there (the
     *  first there, in a match of one goal), else one naming him a minute off. A goal line is one
     *  Sportmonks marks, or one that says a goal, as it marks not every one. */
    goalLine(goal: SportmonksEvent): Line | undefined {
      const clock = clockOf(goal);
      const near = lines.filter((line) => line.half === halfOfEvent(goal) && Math.abs(line.clock - clock) <= GOAL_LINE_MINUTES && isGoalLine(line));
      const there = near.filter((line) => line.clock === clock);
      const scorerIn = (some: readonly Line[]) => some.find((line) => optaScorer(line) === goal.playerId) ?? some.find((line) => firstNamed(line.text, match.nameById) === goal.playerId);
      return scorerIn(there) ?? (there.length === 1 || oneGoal ? there[0] : undefined) ?? scorerIn(near);
    },
    /** Where a goal with no line of its own falls: after its minute's last line. Near enough for a
     *  penalty, whose award is minutes before; never for a shot, which hangs on the order in the minute. */
    placeOf(goal: SportmonksEvent): Line | undefined {
      const half = halfOfEvent(goal);
      const last = lines.findLast((line) => line.half === half && line.clock <= clockOf(goal));
      return last && { id: last.id, order: last.order + 1, clock: clockOf(goal), half, text: "" };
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
    /** The side's shots that led to the goal, latest first. Sportmonks posts a scramble's shots under
     *  its goal line, in the order they came. Those win over the shots before the goal, unless the
     *  nearest of them is in the goal's minute and as near; those are the side's shots in the lookback
     *  back to the last time play stopped (`sincePlayStopped`), so `S24.8` can walk back to the first chance. */
    shotsLeadingTo(goal: Line, side: number): Shot[] {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, SHOT_LOOKBACK_MINUTES)).reverse();
      const leading = shotsIn(sincePlayStopped(before, side, goal), side);
      const nearest = leading[0];
      const scramble = scrambleUnder(goal, side);
      const first = scramble.at(-1);
      if (nearest === undefined || first === undefined) return nearest === undefined ? scramble : leading;
      const nearer = at(nearest.line, goal) && goal.order - nearest.line.order <= first.line.order - goal.order;
      return nearer ? leading : scramble;
    },
    /** A team-mate's miss posted straight after the goal line, in its minute. */
    missStraightAfter(goal: Line, side: number): number | null {
      const next = lines.find((line) => line.order > goal.order);
      const miss = next !== undefined && at(next, goal) ? missOf(next) : null;
      return miss !== null && miss.side === side ? miss.man : null;
    },
    /** The penalty's award before the goal line: the fouled man, or the shooter whose shot hit the
     *  hand (his shot the side's nearest before the handball line, back to the last time play stopped). */
    penaltyAward(goal: Line, side: number): { man: number | null; rule: AssistRule } | undefined {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, PENALTY_LOOKBACK_MINUTES)).reverse();
      for (const line of before) {
        const won = PENALTY_WON_LINE.exec(line.text);
        if (won !== null && sideNamed(won[1]!) === side) return { man: manNamed(won[2]!, side), rule: ASSIST_RULE.penaltyWon };
        const fouled = looseMan(line, (type) => type === FEED_TYPE.penaltyWon);
        if (fouled !== null && fouled.side === side) return { man: fouled.man, rule: ASSIST_RULE.penaltyWon };
        const given = loose(line.text);
        if (HANDBALL_LINE.test(line.text) || (given?.type === FEED_TYPE.penaltyLost && given.handball)) {
          // The other side's handball posted beside the penalty is the penalty's own, so no stop before it.
          const itsOwn = (one: Line) => at(one, line) && ![undefined, side].includes(handballBy(one));
          const led = before.filter((one) => one.order < line.order && within(one, line, SHOT_LOOKBACK_MINUTES) && !itsOwn(one));
          const [shot] = shotsIn(sincePlayStopped(led, side), side);
          return { man: shot?.man ?? null, rule: ASSIST_RULE.handball };
        }
      }
      return undefined;
    },
    /** The side's man VAR named last on giving it a penalty before the goal, by the match's
     *  events: the fouled man, wherever the commentary could be checked (docs/sportmonks.md). */
    varPenalty(goal: SportmonksEvent, side: number): number | null {
      const since = (event: SportmonksEvent) => clockOf(goal) - clockOf(event);
      const given = match.events.findLast(
        (event) => event.typeId === SM_EVENT_TYPE.var && event.addition === VAR_PENALTY_GIVEN && event.playerId !== null && sideOfMan.get(event.playerId) === side && halfOfEvent(event) === halfOfEvent(goal) && since(event) >= 0 && since(event) <= PENALTY_LOOKBACK_MINUTES,
      );
      return given?.playerId ?? null;
    },
    /** The side's man who last won a free kick before the goal line; nobody where the other side's
     *  handball gave a later one, as nobody was fouled for that. */
    freeKickWon(goal: Line, side: number): number | null {
      const before = lines.filter((line) => line.order < goal.order && within(line, goal, FREE_KICK_LOOKBACK_MINUTES)).reverse();
      for (const line of before) {
        const handled = handballBy(line);
        if (handled !== undefined && handled !== side) return null;
        const won = manOf(FREE_KICK_WON_LINE.exec(line.text)) ?? looseMan(line, (type) => type === FEED_TYPE.freeKickWon);
        if (won !== null && won.side === side) return won.man;
      }
      return null;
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
