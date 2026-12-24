// A Sportmonks match's text commentary (its `comments` include, Opta's wording) as our own short
// lines (#1426, spec/10 `S10.4`): the shots, corners, fouls, offsides and stoppages its events
// timeline leaves out, "10' SHOT Luke McCowan, saved". What the timeline tells itself (goals, cards,
// substitutions, VAR) is skipped here and written from it, with the players' ids, by
// sportmonksCommentary.ts, as are the kick-off and full time. Pure.
// Sportmonks sends no type for a line, only its words, so each is known by how Opta writes it. The
// words are the same as in the Premier League's own stream, whose lines recorded in October 2026 carry
// a type: the tests hold every one of them to it. One worded any other way is read by its few telling
// words instead (sportmonksLooseLines.ts), as most matches' now are (docs/sportmonks.md).

import { FEED_TYPE, lineWords, type WrittenLine } from "../matches/commentary";
import type { StoredCommentary } from "../matches/matchCommentary";
import { looseLine } from "./sportmonksLooseLines";
import type { SportmonksComment } from "./sportmonksMatch";

export const MISS_LINE = /^Attempt missed\. (.+?) \(([^)]+)\)/;
export const WOODWORK_LINE = /^(.+?) \(([^)]+)\) hits the (?:left post|right post|post|bar|crossbar)\b/;
export const FREE_KICK_WON_LINE = /^(.+?) \(([^)]+)\) wins a free kick\b/;

/** Each kind of line written here: the Premier League's type for it, and how Opta words it, its first
 *  group the man it names. */
const WORDED: readonly { type: string; pattern: RegExp }[] = [
  { type: FEED_TYPE.lineup, pattern: /^Lineups are announced/ },
  { type: FEED_TYPE.end1, pattern: /^First Half ends/ },
  { type: FEED_TYPE.start, pattern: /^Second Half begins/ },
  { type: FEED_TYPE.addedTime, pattern: /^Fourth official has announced/ },
  { type: FEED_TYPE.startDelay, pattern: /^Delay in match/ },
  { type: FEED_TYPE.endDelay, pattern: /^Delay over/ },
  { type: FEED_TYPE.miss, pattern: MISS_LINE },
  { type: FEED_TYPE.attemptSaved, pattern: /^Attempt saved\. (.+?) \(/ },
  { type: FEED_TYPE.attemptBlocked, pattern: /^Attempt blocked\. (.+?) \(/ },
  { type: FEED_TYPE.post, pattern: WOODWORK_LINE },
  { type: FEED_TYPE.corner, pattern: /^Corner, .+?\. Conceded by (.+?)\.?$/ },
  { type: FEED_TYPE.offside, pattern: /^Offside, .+?\. (?:.+, but )?(.+?) is caught offside/ },
  { type: FEED_TYPE.freeKickLost, pattern: /^(?:Foul|Handball|Hand ball) by (.+?) \(/ },
  { type: FEED_TYPE.freeKickWon, pattern: FREE_KICK_WON_LINE },
  { type: FEED_TYPE.penaltyWon, pattern: /^Penalty [^.]+\. (.+?) draws a foul/ },
  { type: FEED_TYPE.penaltyLost, pattern: /^Penalty conceded by (.+?) \(/ },
  { type: FEED_TYPE.playerRetired, pattern: /^(.+?) went off injured/ },
];

/** The lines told elsewhere: the timeline's own, and the kick-off's and full time's. */
const TOLD_ELSEWHERE: readonly RegExp[] = [
  /^First Half begins/,
  /^Second Half ends/,
  /^Match ends/,
  /^Goal!/,
  /^Own Goal by /,
  /^GOAL OVERTURNED BY VAR/,
  /^VAR (?:Decision|Checking)/,
  /^Penalty (?:missed|saved)/,
  /^Second yellow card to /,
  / is shown the (?:yellow|red) card/,
  /^Substitution, /,
];

/** What a line's words say it is: its type and the man it names, null where it names none; `told`
 *  for one told elsewhere; null for one worded as none of those here. */
export function commentKind(text: string): { type: string; name: string | null } | "told" | null {
  if (TOLD_ELSEWHERE.some((pattern) => pattern.test(text))) return "told";
  for (const { type, pattern } of WORDED) {
    const found = pattern.exec(text);
    if (found !== null) return { type, name: found[1] ?? null };
  }
  return null;
}

/** A comment's line's `sourceId`: below nought, so it is never an event's, whose ids are another
 *  list's, nor the kick-off's or full time's (sportmonksCommentary.ts). */
const sourceIdOf = (comment: SportmonksComment) => -comment.id;

/** The lines written from comments among a match's stored ones (newest first), oldest first, as
 *  `commentLines` gives them. */
export function heldCommentLines(stored: StoredCommentary["lines"]): WrittenLine[] {
  const held = stored.filter(({ sourceId }) => sourceId < 0).toReversed();
  return held.map(({ sourceId, text, minute = null, addedMinute = null, type = "", playerCodes = [] }) => ({ sourceId, text, minute, addedMinute, type, playerCodes }));
}

/** A match's comments as lines, oldest first by Sportmonks' own `order`; one sent twice is one line,
 *  its newest sending. A man is named as the comment names him, and matched to his id where one man
 *  in `nameById` has that name. `unread` holds the words of any known neither here nor elsewhere,
 *  left out. */
export function commentLines(comments: readonly SportmonksComment[], nameById: ReadonlyMap<number, string>): { lines: WrittenLine[]; unread: string[] } {
  const lines: WrittenLine[] = [];
  const unread: string[] = [];
  const once = [...new Map(comments.map((comment) => [comment.id, comment])).values()];
  for (const comment of once.sort((one, other) => (one.order ?? 0) - (other.order ?? 0))) {
    const text = comment.comment.trim();
    const kind = comment.isGoal ? "told" : (commentKind(text) ?? looseKind(text, nameById));
    if (kind === "told") continue;
    if (kind === null) {
      unread.push(text);
      continue;
    }
    const { type, name } = kind;
    const { minute, extraMinute: addedMinute } = comment;
    const named = name === null ? [] : [idNamed(name, nameById)];
    // An offside's first man is the one who played the ball, whom the words don't name.
    const playerCodes = type === FEED_TYPE.offside ? [null, ...named] : named;
    const line = { minute, addedMinute, type, playerCodes };
    // Every type above is one `lineWords` words, which the tests hold.
    lines.push({ sourceId: sourceIdOf(comment), text: lineWords(line, () => name!)!, ...line });
  }
  return { lines, unread };
}

/** `commentKind` for a line in loose words, its man under his lineup name. */
function looseKind(text: string, nameById: ReadonlyMap<number, string>): ReturnType<typeof commentKind> {
  const said = looseLine(text, nameById);
  return said === null || said === "told" ? said : { type: said.type, name: said.man === null ? null : nameById.get(said.man)! };
}

/** The one man of that name; null for none, or two. */
function idNamed(name: string, nameById: ReadonlyMap<number, string>): number | null {
  const found = [...nameById].filter(([, each]) => each === name);
  return found.length === 1 ? found[0]![0] : null;
}
