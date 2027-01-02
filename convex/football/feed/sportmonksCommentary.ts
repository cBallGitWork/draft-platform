// Our own commentary from a Sportmonks match (#1418, #1426, spec/10, The commentary, `S10.4`):
// CM-terse lines ("62' GOAL Saka, assist Ødegaard") for its goals, cards, substitutions and VAR
// calls, from its events timeline, each keyed on Sportmonks' event id, so a re-read rewrites a line
// and never doubles it; among them, by minute, the lines its text commentary gives
// (sportmonksCommentLines.ts); and a kick-off and a full-time line, written from the score, so
// neither waits on the commentary. Pure: one read of a match in, the lines and the delay
// `matchCommentary.ts` stores out; the live tick and late stats call it (sportmonksStoreMatch.ts).

import type { Infer } from "convex/values";
import type { ruledLine } from "../../schema";
import { FULL_MINUTES, HALF_MINUTES } from "../../shared/time";
import type { ScoreRead } from "../matches/scoreReads";
import { byEventMinute, type SportmonksEvent } from "./sportmonksMatch";
import { assistWords, FEED_TYPE, fullTimeWords, halfTimeWords, isHalfTimeLine, kickOffWords, matchScoreWords, minuteOf, UNLISTED_NAME, type MatchHeader, type WrittenLine } from "../matches/commentary";
import { behind, joinedReasons, type CommentaryRead, type MatchClubs } from "../matches/matchCommentary";
import { ASSIST_REASON } from "./sportmonksAssistRule";
import { GOAL_TYPES } from "./sportmonksEventStats";
import type { RuledAssist } from "./sportmonksAssists";
import { SM_EVENT_TYPE } from "./sportmonksIds";

/** A missed penalty's line type, which Opta's types have no name for. */
export const MISSED_PENALTY_TYPE = "missed penalty";

interface Wording {
  /** The line's type, as Opta names it where it does, which the matchup prices a goal, an assist
   *  or a card by (#44). */
  type: string;
  words: (man: string, other: string | null, event: SportmonksEvent) => string;
}

/** A goal's words by its line's type: `man` its scorer, `other` its assister, as the input names
 *  them. A goal the admin moved is worded by them too (matches/movedGoalLines.ts). */
export const GOAL_WORDS = {
  [FEED_TYPE.goal]: (man: string, other: string | null) => (other === null ? `GOAL ${man}` : `GOAL ${man}, assist ${other}`),
  [FEED_TYPE.penaltyGoal]: (man: string) => `GOAL ${man}, penalty`,
  [FEED_TYPE.ownGoal]: (man: string) => `OWN GOAL ${man}`,
} as const;

/** An event line's text: its minute ("62'", null for none), its words, and how its ruled assist stands
 *  where the site ruled one (`S24.18`), `assister` the man given it. */
export function eventLineText(minute: string | null, said: string, ruled: Infer<typeof ruledLine> | undefined, assister: string | null): string {
  const words = ruled === undefined ? said : `${said}, ${assistWords({ ...ruled, assister })}`;
  return minute === null ? words : `${minute} ${words}`;
}

/** Each worded event type: `man` is its player, `other` its related player (the goal's assister, the
 *  man a substitute replaces), named as the input names them. */
const WORDING: Readonly<Record<number, Wording>> = {
  [SM_EVENT_TYPE.goal]: { type: FEED_TYPE.goal, words: GOAL_WORDS[FEED_TYPE.goal] },
  [SM_EVENT_TYPE.penaltyGoal]: { type: FEED_TYPE.penaltyGoal, words: GOAL_WORDS[FEED_TYPE.penaltyGoal] },
  [SM_EVENT_TYPE.ownGoal]: { type: FEED_TYPE.ownGoal, words: GOAL_WORDS[FEED_TYPE.ownGoal] },
  [SM_EVENT_TYPE.missedPenalty]: { type: MISSED_PENALTY_TYPE, words: (man) => `PENALTY ${man}, missed` },
  [SM_EVENT_TYPE.yellowCard]: { type: FEED_TYPE.yellowCard, words: (man) => `YELLOW ${man}` },
  [SM_EVENT_TYPE.secondYellow]: { type: FEED_TYPE.secondYellow, words: (man) => `RED ${man}, second yellow` },
  [SM_EVENT_TYPE.redCard]: { type: FEED_TYPE.redCard, words: (man) => `RED ${man}` },
  [SM_EVENT_TYPE.substitution]: { type: FEED_TYPE.substitution, words: (man, other) => `SUB ${man} on, ${other ?? UNLISTED_NAME} off` },
  [SM_EVENT_TYPE.var]: { type: FEED_TYPE.refereeDecision, words: (man, _other, event) => varWords(man, event) },
  [SM_EVENT_TYPE.varCard]: { type: FEED_TYPE.refereeDecision, words: (man, _other, event) => varWords(man, event) },
};

export interface SportmonksCommentary {
  /** Newest first, as the stored commentary's: a vidiprinter. */
  lines: WrittenLine[];
  /** Events of a type with no wording here: kept out of `lines`, and reported, never dropped unseen. */
  unworded: SportmonksEvent[];
}

/** An event's minute as its line shows it, null with none. */
export const eventMinute = ({ minute, extraMinute }: Pick<SportmonksEvent, "minute" | "extraMinute">) => (minute === null ? null : minuteOf(minute, extraMinute));

/** How a ruled assist stands (`S24.18`): under review while it is a dubious goal, then why. */
export const standingOf = ({ settled, rule }: RuledAssist) => ({ underReview: !settled, reason: settled ? ASSIST_REASON[rule] : null });

/** One match's events as lines, each man named by his Sportmonks player id in `nameById`. An event
 *  sent twice is one line, its newest sending; a man with no name given is `UNLISTED_NAME`. Events
 *  in the same minute keep the order the match read stored them in (sportmonksMatch.ts). A goal the
 *  assist rules ruled (`ruledAssists`, the match row's) says how its assist stands. */
export function sportmonksCommentary(
  events: readonly SportmonksEvent[],
  nameById: ReadonlyMap<number, string>,
  ruledAssists: readonly RuledAssist[] = [],
): SportmonksCommentary {
  const byId = new Map<number, SportmonksEvent>();
  for (const event of events) byId.set(event.id, event);
  const ruledById = new Map(ruledAssists.map((ruled) => [ruled.eventId, ruled]));
  const named = (id: number | null) => (id === null ? null : (nameById.get(id) ?? UNLISTED_NAME));
  const lines: WrittenLine[] = [];
  const unworded: SportmonksEvent[] = [];
  for (const event of [...byId.values()].sort(byEventMinute).reverse()) {
    const wording = WORDING[event.typeId];
    if (wording === undefined) {
      unworded.push(event);
      continue;
    }
    const ruled = ruledById.get(event.id);
    // A ruled assist is told after the words, never in them: one sent with its assister is ruled only
    // once the admin gives it to him (#4158).
    const said = wording.words(named(event.playerId) ?? UNLISTED_NAME, ruled === undefined ? named(event.relatedPlayerId) : null, event);
    const standing = ruled === undefined ? undefined : standingOf(ruled);
    lines.push({
      sourceId: event.id,
      text: eventLineText(eventMinute(event), said, standing, ruled === undefined ? null : named(ruled.assisterId)),
      minute: event.minute,
      addedMinute: event.extraMinute,
      type: wording.type,
      playerIds: menOf(event.playerId, ruled === undefined ? event.relatedPlayerId : ruled.assisterId),
      ...(standing !== undefined && { ruled: standing }),
    });
  }
  return { lines, unworded };
}

/** A line's men, each in the place that gives his part (matchScorers.ts, matchSubs.ts,
 *  vidiprinter.ts), so one Sportmonks doesn't name before one it does keeps his place as null. */
function menOf(first: number | null, second: number | null): (number | null)[] {
  if (second !== null) return [first, second];
  return first === null ? [] : [first];
}

/** The kick-off and full-time lines' `sourceId`s, which are no event's nor comment's. */
export const KICK_OFF_LINE_ID = 0;
export const FULL_TIME_LINE_ID = Number.MAX_SAFE_INTEGER;

/** The parts of a match its lines fall in, in order: the first half's added time and the second
 *  half's first minutes count alike, so a minute alone can't place a line. */
const PART = { before: 0, firstHalf: 1, break: 2, secondHalf: 3 } as const;

interface Placed { line: WrittenLine; part: number; clock: number }

const partAt = (minute: number): number => (minute > HALF_MINUTES ? PART.secondHalf : PART.firstHalf);

/** The match's lines, newest first: the `kickOff`, its comments (oldest first) and its events by
 *  part, then minute, an event above the minute's comments, which led to it. */
function inOrder(kickOff: WrittenLine, comments: readonly WrittenLine[], events: readonly WrittenLine[]): WrittenLine[] {
  let part: number = PART.firstHalf;
  let clock = 0;
  const said = comments.map((line): Placed => {
    if (line.type === FEED_TYPE.lineup) return { line, part: PART.before, clock };
    if (line.type === FEED_TYPE.end1) part = PART.break;
    else if (line.type === FEED_TYPE.start) part = PART.secondHalf;
    else if (line.minute !== null) part = Math.max(part, partAt(line.minute));
    // One sent with no minute stays by the one before it.
    if (line.minute !== null) clock = line.minute + (line.addedMinute ?? 0);
    return { line, part, clock };
  });
  const happened = events.toReversed().map((line): Placed => {
    const minute = line.minute ?? 0;
    return { line, part: partAt(minute), clock: minute + (line.addedMinute ?? 0) };
  });
  // Sorting is stable, so within a minute the comments, put in first, stay first.
  const placed: Placed[] = [{ line: kickOff, part: PART.firstHalf, clock: 0 }, ...said, ...happened];
  return placed.sort((one, other) => one.part - other.part || one.clock - other.clock).map(({ line }) => line).reverse();
}

/** One read of a match that has kicked off, as its commentary is written from it. */
export interface SportmonksCommentaryInput {
  events: readonly SportmonksEvent[];
  /** Its text commentary's lines, oldest first (`commentLines`). */
  comments: readonly WrittenLine[];
  score: ScoreRead;
  clubs: MatchClubs;
  nameById: ReadonlyMap<number, string>;
  ruledAssists: readonly RuledAssist[];
}

/** One read's lines, from kick-off to, once the match is over, full time, and why the commentary is
 *  delayed: an unworded event, or the newest line trailing the match clock by over
 *  `COMMENTARY_BEHIND_MINUTES` (`S10.5`). */
export function sportmonksCommentaryRead({ events, comments, score, clubs, nameById, ruledAssists }: SportmonksCommentaryInput): CommentaryRead {
  const { lines: eventLines, unworded } = sportmonksCommentary(events, nameById, ruledAssists);
  const untimed = { addedMinute: null, playerIds: [] };
  const kickOff: WrittenLine = { sourceId: KICK_OFF_LINE_ID, text: kickOffWords(clubs), minute: 0, type: FEED_TYPE.start, ...untimed };
  const atHalfTime = { ...clubs, ...halfTimeScore(events) };
  const named = comments.map((line) => (isHalfTimeLine(line) ? { ...line, text: halfTimeWords(line, atHalfTime) } : line));
  const scoreAt = new Map(events.map((event) => [event.id, goalScore(event)]));
  const scored = eventLines.map((line) => {
    const made = scoreAt.get(line.sourceId) ?? null;
    return made === null ? line : { ...line, score: matchScoreWords({ ...clubs, ...made }) };
  });
  const lines = inOrder(kickOff, named, scored);
  if (score.state === "fullTime") {
    const header = { ...clubs, homeGoals: score.homeGoals ?? 0, awayGoals: score.awayGoals ?? 0 };
    lines.unshift({ sourceId: FULL_TIME_LINE_ID, text: fullTimeWords(header), minute: FULL_MINUTES, type: FEED_TYPE.matchEnds, ...untimed });
  }
  return { lines, delayed: joinedReasons([behind(lines, score), unwordedReason(unworded)]) };
}

type Goals = Pick<MatchHeader, "homeGoals" | "awayGoals">;

/** The score a goal made, off its `result` ("2-1", home first), so an own goal counts for the side it
 *  went to; null for any other event, or a goal sent with no score yet (while VAR checks it). */
function goalScore({ typeId, result }: SportmonksEvent): Goals | null {
  const found = GOAL_TYPES.has(typeId) ? /^(\d+)-(\d+)$/.exec(result ?? "") : null;
  return found === null ? null : { homeGoals: Number(found[1]), awayGoals: Number(found[2]) };
}

/** The score at half-time: the first half's last goal's `result` ("1-0", home first), so an own
 *  goal counts for the side it went to. A goal sent with no score yet (while VAR checks it) is left
 *  out until a read brings it. */
function halfTimeScore(events: readonly SportmonksEvent[]): Goals {
  let score = { homeGoals: 0, awayGoals: 0 };
  for (const event of events) {
    const made = goalScore(event);
    if (made === null || event.minute === null || event.minute > HALF_MINUTES) continue;
    if (made.homeGoals + made.awayGoals > score.homeGoals + score.awayGoals) score = made;
  }
  return score;
}

/** "VAR Baur, goal disallowed": the call as Sportmonks words it, when it does. A real read sends it
 *  in `addition` with `info` empty (Celtic v Kilmarnock, #1450); the docs show it in `info`. */
function varWords(man: string, event: SportmonksEvent): string {
  const head = event.playerId === null ? "VAR" : `VAR ${man}`;
  const call = event.addition ?? event.info;
  return call === null ? head : `${head}, ${call.toLowerCase()}`;
}

function unwordedReason(events: readonly SportmonksEvent[]): string | null {
  if (events.length === 0) return null;
  const types = [...new Set(events.map((event) => event.typeId))];
  return `${events.length} events of a type with no wording (${types.join(", ")})`;
}
