// Our own commentary's words (spec/10, The commentary; #43): short CM-terse lines ("62' GOAL Saka,
// assist Ødegaard") with a kick-off and a full-time line. Pure: Sportmonks' match gives the lines
// (feed/sportmonksCommentary.ts, feed/sportmonksCommentLines.ts) and matchCommentary.ts
// stores them.
// Championship Manager's and Football Manager's commentary is a style reference only; none of it
// is copied.

import type { Infer } from "convex/values";
import type { ruledLine } from "../../schema";
import { figureWords } from "../../shared/numberWords";

/** The match as the full-time line shows it: each club's short name ("ARS") and its goals. */
export interface MatchHeader {
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export interface WrittenLine {
  /** The feed line it was written from, so a later read can replace it. */
  sourceId: number;
  text: string;
  /** The match minute and its type: what the matchup sorts its matches' lines by, prices a goal, an
   *  assist or a card by, and finds the full-time line by (#44). "45+2" is minute 45 and added
   *  minute 2; both are null on a line with no time (the lineups'). */
  minute: number | null;
  addedMinute: number | null;
  type: string;
  playerIds: (number | null)[];
  /** How a goal's ruled assist stands (spec/24 `S24.18`), on a goal sent with no assister. */
  ruled?: Infer<typeof ruledLine>;
  /** A goal's match and the score it made, "ARS 2–1 CHE" (`S10.37`). */
  score?: string;
}

/** How a goal's assist the site ruled reads, on its line, the match page's scorers and his card alike
 *  (spec/24 `S24.18`): the man and why, or no assist and why, once settled. */
export const assistWords = ({ underReview, assister, reason }: { underReview: boolean; assister: string | null; reason: string | null }) =>
  underReview ? "assist under review" : `${assister === null ? "no assist" : `assist ${assister}`} (${reason})`;

/** For a man the feed names but the site does not hold. */
export const UNLISTED_NAME = "unknown";

const SCORE_DASH = "–";

/** The feed's types this file words or deliberately leaves out. */
export const FEED_TYPE = {
  lineup: "lineup",
  start: "start",
  end1: "end 1",
  end2: "end 2",
  matchEnds: "end 14",
  addedTime: "added time",
  startDelay: "start delay",
  endDelay: "end delay",
  goal: "goal",
  penaltyGoal: "penalty goal",
  ownGoal: "own goal",
  varCancelledGoal: "VAR cancelled goal",
  miss: "miss",
  attemptSaved: "attempt saved",
  attemptBlocked: "attempt blocked",
  post: "post",
  yellowCard: "yellow card",
  secondYellow: "secondyellow card",
  redCard: "red card",
  substitution: "substitution",
  corner: "corner",
  offside: "offside",
  freeKickLost: "free kick lost",
  freeKickWon: "free kick won",
  penaltyWon: "penalty won",
  penaltyLost: "penalty lost",
  refereeDecision: "contentious referee decisions",
  playerRetired: "player retired",
} as const;

/** One line's names, by the part the feed's order gives each man (docs/pl-commentary.md). */
type Named = (index: number) => string;
/** What a line's words are written from, its men's names apart. */
type LineSaid = Pick<WrittenLine, "minute" | "addedMinute" | "type">;

/** Each type of line the text commentary gives, after its minute. Kick-off, full time and what the
 *  events timeline tells (goals, cards, substitutions, VAR calls) are written apart. */
const WORDING: Readonly<Record<string, (man: Named) => string>> = {
  [FEED_TYPE.lineup]: () => "Line-ups out",
  [FEED_TYPE.end1]: () => "HT",
  [FEED_TYPE.start]: () => "Second half",
  [FEED_TYPE.addedTime]: () => "Added time",
  [FEED_TYPE.startDelay]: () => "Delay",
  [FEED_TYPE.endDelay]: () => "Play on",
  [FEED_TYPE.miss]: (man) => `SHOT ${man(0)}, off target`,
  [FEED_TYPE.attemptSaved]: (man) => `SHOT ${man(0)}, saved`,
  [FEED_TYPE.attemptBlocked]: (man) => `SHOT ${man(0)}, blocked`,
  [FEED_TYPE.post]: (man) => `SHOT ${man(0)}, off the woodwork`,
  [FEED_TYPE.corner]: (man) => `Corner, conceded by ${man(0)}`,
  [FEED_TYPE.offside]: (man) => `Offside ${man(1)}`,
  [FEED_TYPE.freeKickLost]: (man) => `Foul ${man(0)}`,
  [FEED_TYPE.freeKickWon]: (man) => `Free kick ${man(0)}`,
  [FEED_TYPE.penaltyWon]: (man) => `PENALTY won by ${man(0)}`,
  [FEED_TYPE.penaltyLost]: (man) => `PENALTY conceded by ${man(0)}`,
  [FEED_TYPE.playerRetired]: (man) => `OFF INJURED ${man(0)}`,
};

/** A line's words after its minute, each man named by `man` from his place in the line; null for a
 *  type with no wording here. */
export function lineWords(line: LineSaid, man: Named): string | null {
  const wording = WORDING[line.type];
  if (wording === undefined) return null;
  const words = wording(man);
  return line.minute === null ? words : `${minuteOf(line.minute, line.addedMinute)} ${words}`;
}

/** "KO ARS v CHE". */
export function kickOffWords({ home, away }: Pick<MatchHeader, "home" | "away">): string {
  return `KO ${home} v ${away}`;
}

/** Whether a stored line is the kick-off's: a start at minute 0, so not the second half's restart,
 *  which has the same type at a later minute. */
export const isKickOff = ({ type, minute }: { type?: string; minute?: number | null }) => type === FEED_TYPE.start && minute === 0;

/** The stored kick-off line with the men named after it, in the order given: "KO ARS v CHE: Saka,
 *  Palmer". The matchup adds its own lineups' men to it, as to the full-time line's. */
export const withKickOffMen = (match: string, names: readonly string[]): string => (names.length === 0 ? match : `${match}: ${names.join(", ")}`);

/** "ARS 2–1 CHE": the match and its score, as the full-time line, the half-time ones and a goal name it. */
export const matchScoreWords = (header: MatchHeader): string => `${header.home} ${header.homeGoals}${SCORE_DASH}${header.awayGoals} ${header.away}`;

/** "FT ARS 2–1 CHE": the score alone. Each league scores its own way (#421), so the points are the
 *  matchup's to add (withFullTimePoints). */
export function fullTimeWords(header: MatchHeader): string {
  return `FT ${matchScoreWords(header)}`;
}

/** Whether a line is half-time's or the second half's restart: the lines that name their match and
 *  its half-time score, as kick-off and full time do, so two matches' in one feed are told apart (#4182). */
export const isHalfTimeLine = ({ type, minute }: { type: string; minute: number | null }) => type === FEED_TYPE.end1 || (type === FEED_TYPE.start && !isKickOff({ type, minute }));

/** "45+3' HT ARS 1–1 WOL", "46' Second half ARS 1–1 WOL": a half-time line's words with its match
 *  and the score at half-time after them. */
export function halfTimeWords(line: LineSaid, header: MatchHeader): string {
  return `${lineWords(line, () => UNLISTED_NAME)} ${matchScoreWords(header)}`;
}

/** The stored full-time line's score with each man's points after it, in the order given: the
 *  matchup adds its own lineups' men to it (#44). */
export function withFullTimePoints(score: string, points: readonly { name: string; points: number }[]): string {
  if (points.length === 0) return score;
  return `${score}: ${points.map((each) => `${each.name} ${figureWords(each.points)}`).join(", ")}`;
}

/** "62'", "45+2'". */
export function minuteOf(minute: number, addedMinute: number | null): string {
  return addedMinute ? `${minute}+${addedMinute}'` : `${minute}'`;
}
