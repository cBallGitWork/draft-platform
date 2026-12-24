// Our own commentary from a Sportmonks match (#1418, #1426, spec/10, The commentary, `S10.4`):
// CM-terse lines ("62' GOAL Saka, assist Ødegaard") for its goals, cards, substitutions and VAR
// calls, from its events timeline, each keyed on Sportmonks' event id, so a re-read rewrites a line
// and never doubles it; among them, by minute, the lines its text commentary gives
// (sportmonksCommentLines.ts); and a kick-off and a full-time line, written from the score, so
// neither waits on the commentary. Pure: one read of a match in, the lines and the delay
// `matchCommentary.ts` stores out; the live tick and late stats call it (sportmonksLive.ts).

import { FULL_MINUTES, HALF_MINUTES } from "../../shared/time";
import type { ScoreRead } from "../scoreReads";
import { byEventMinute, type SportmonksEvent } from "./sportmonksMatch";
import { FEED_TYPE, fullTimeWords, kickOffWords, minuteOf, UNLISTED_NAME, type WrittenLine } from "../commentary";
import { behind, joinedReasons, type CommentaryRead, type MatchClubs } from "../matchCommentary";
import { ASSIST_RULE, type AssistRule } from "./sportmonksAssistRule";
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

/** Each worded event type: `man` is its player, `other` its related player (the goal's assister, the
 *  man a substitute replaces), named as the input names them. */
const WORDING: Readonly<Record<number, Wording>> = {
  [SM_EVENT_TYPE.goal]: { type: FEED_TYPE.goal, words: (man, other) => (other === null ? `GOAL ${man}` : `GOAL ${man}, assist ${other}`) },
  [SM_EVENT_TYPE.penaltyGoal]: { type: FEED_TYPE.penaltyGoal, words: (man) => `GOAL ${man}, penalty` },
  [SM_EVENT_TYPE.ownGoal]: { type: FEED_TYPE.ownGoal, words: (man) => `OWN GOAL ${man}` },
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

/** The one-line reason a ruled assist shows once settled (`S24.18`), by the rule that gave it. */
export const ASSIST_REASON: Readonly<Record<AssistRule, string>> = {
  [ASSIST_RULE.statsAssist]: "in his stats",
  [ASSIST_RULE.lastPass]: "last pass",
  [ASSIST_RULE.rebound]: "his shot, scored on the rebound",
  [ASSIST_RULE.firstChance]: "set up the first chance",
  [ASSIST_RULE.penaltyWon]: "won the penalty",
  [ASSIST_RULE.handball]: "his shot hit the hand",
  [ASSIST_RULE.varPenalty]: "won the penalty",
  [ASSIST_RULE.freeKickWon]: "won the free kick",
  [ASSIST_RULE.takerWonIt]: "the taker won it himself",
  [ASSIST_RULE.ownGoal]: "his cross or shot turned in",
  [ASSIST_RULE.obviousNone]: "no pass made it",
  [ASSIST_RULE.none]: "no pass made it",
  [ASSIST_RULE.setByAdmin]: "set by the admin",
};

/** What a goal the rules ruled adds to its line (`S24.18`): "assist under review" while it is a
 *  dubious goal, then the assister, or "no assist", with the reason. */
function ruledWords(ruled: RuledAssist, named: (id: number | null) => string | null): string {
  if (!ruled.settled) return "assist under review";
  const reason = ASSIST_REASON[ruled.rule];
  return ruled.assisterId === null ? `no assist (${reason})` : `assist ${named(ruled.assisterId)} (${reason})`;
}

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
    const said = wording.words(named(event.playerId) ?? UNLISTED_NAME, named(event.relatedPlayerId), event);
    const words = ruled === undefined ? said : `${said}, ${ruledWords(ruled, named)}`;
    lines.push({
      sourceId: event.id,
      text: event.minute === null ? words : `${minuteOf(event.minute, event.extraMinute)} ${words}`,
      minute: event.minute,
      addedMinute: event.extraMinute,
      type: wording.type,
      playerCodes: menOf(event.playerId, event.relatedPlayerId ?? ruled?.assisterId ?? null),
      ...(ruled !== undefined && { ruled: { underReview: !ruled.settled, reason: ruled.settled ? ASSIST_REASON[ruled.rule] : null } }),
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
  const untimed = { addedMinute: null, playerCodes: [] };
  const kickOff: WrittenLine = { sourceId: KICK_OFF_LINE_ID, text: kickOffWords(clubs), minute: 0, type: FEED_TYPE.start, ...untimed };
  const lines = inOrder(kickOff, comments, eventLines);
  if (score.state === "fullTime") {
    const header = { ...clubs, homeGoals: score.homeGoals ?? 0, awayGoals: score.awayGoals ?? 0 };
    lines.unshift({ sourceId: FULL_TIME_LINE_ID, text: fullTimeWords(header), minute: FULL_MINUTES, type: FEED_TYPE.matchEnds, ...untimed });
  }
  return { lines, delayed: joinedReasons([behind(lines, score), unwordedReason(unworded)]) };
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
