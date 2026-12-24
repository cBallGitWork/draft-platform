// What the Dubious goals tab says (spec/24 S24.19 to S24.29), in one place for Craig to change in the
// pull request. Why one is refused is the server's to say.

import { minuteOf } from "../../../convex/football/commentary";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { capitalised } from "../../../convex/shared/moments";
import { DAY_MS } from "../../../convex/shared/time";
import { fullTime, liveWords, ownGoalWords, scoreWords, versusWords } from "../../shared/match/words";
import { listSeparator } from "../../shared/words";
import { timeOfDayWords, whenWords } from "../../shared/when/words";
import type { DubiousGoal } from "./seam";

const rulesPick = "rules' pick";
export { waitingTitle } from "../positionsTab/words";
export const countsUntilWords = `The ${rulesPick} counts until you settle it`;
export const noneWaitingWords = "None waiting.";
export const waitingColumns = {
  goal: { short: "Goal", long: "Goal" },
  club: { short: "For", long: "The club it counts for" },
  match: { short: "Match", long: "Match" },
  pick: { short: "Rules' pick", long: "Who the rules give the assist to" },
  locks: { short: "Locks", long: "When the rules' pick stands" },
} as const;

type Timed = { minute: number | null; extraMinute: number | null };
export const minuteWords = ({ minute, extraMinute }: Timed) => (minute === null ? "" : minuteOf(minute, extraMinute));

export const scorerWords = ({ scorer }: DubiousGoal) => scorer?.name ?? "Scorer not named";
/** After his name: "34'", or "34' (og)". */
export const goalMinuteWords = (goal: DubiousGoal) => [minuteWords(goal), goal.ownGoal ? ownGoalWords : ""].filter((part) => part !== "").join(" ");
/** The goal in a line: "Kaoru Mitoma 34'". */
const goalWords = (goal: DubiousGoal) => `${scorerWords(goal)} ${goalMinuteWords(goal)}`.trim();
/** The open goal's plate: "22 Kaoru Mitoma 34', Brighton"; an own goal's club is the other side's. */
export const goalTitle = (goal: DubiousGoal) => {
  const named = goal.scorer === null || goal.scorer.number === null ? goalWords(goal) : `${goal.scorer.number} ${goalWords(goal)}`;
  if (goal.club === null) return named;
  return `${named}, ${goal.ownGoal ? "for " : ""}${goal.club}`;
};
/** A row's button, starting with the words it shows (WCAG 2.5.3; S12.14). */
export const openGoalLabel = (goal: DubiousGoal) => `${goalWords(goal)}: open this goal`;

/** Between the two clubs: the score, or "v" before one is read. */
const betweenWords = ({ home, away }: DubiousGoal) => (home.goals === null || away.goals === null ? versusWords : scoreWords(home.goals, away.goals));
/** The match short, in its cell: "BHA 2–1 FUL". */
export const matchShort = (goal: DubiousGoal) => `${goal.home.shortName} ${betweenWords(goal)} ${goal.away.shortName}`;
/** The match beside the open goal: "Brighton 2–1 Fulham, Premier League, full-time 3.52pm". */
export const matchLong = (goal: DubiousGoal) => {
  const when = goal.fullTimeAt === null ? "still playing" : `${fullTime.long.toLowerCase()} ${timeOfDayWords(goal.fullTimeAt)}`;
  return [`${goal.home.name} ${betweenWords(goal)} ${goal.away.name}`, goal.competition, when].join(listSeparator);
};

export const noAssistWords = "No assist";
export const pickWords = ({ pick }: DubiousGoal) => pick.assister?.name ?? noAssistWords;

/** Whether a lock is close enough for its time alone to say when. */
const withinADay = (at: number, now: number) => at - now < DAY_MS;
/** The Locks cell: the time, "Live" while the match is still on, or "Locked" once the time is up. */
export const locksShort = (closesAt: number | null, now: number) => (closesAt === null ? liveWords : closesAt <= now ? "Locked" : withinADay(closesAt, now) ? timeOfDayWords(closesAt) : whenWords(closesAt));
/** Under Settle it: what happens if he doesn't. */
export const locksLong = (closesAt: number | null, now: number) => {
  if (closesAt === null) return "Still playing. It locks after full-time if you don't settle it.";
  if (closesAt <= now) return `Locked. The ${rulesPick} stands in every league.`;
  return `Locks ${withinADay(closesAt, now) ? `at ${timeOfDayWords(closesAt)}` : whenWords(closesAt)} if you don't. The pick then stands in every league.`;
};

export const commentaryTitle = "Around the goal, from Sportmonks";
export const noCommentaryWords = "No commentary around this goal.";
export const rulesPickLabel = `The ${rulesPick}:`;
/** Why the rules picked him, as a sentence: "His shot, scored on the rebound." */
export const reasonWords = ({ pick: { reason } }: DubiousGoal) => `${capitalised(reason)}.`;

export const whoMadeItTitle = ({ club }: DubiousGoal) => (club === null ? "Who made it" : `Who made it, ${club}`);
export const whoMadeItLabel = (goal: DubiousGoal) => `Who assisted ${goalWords(goal)}`;
/** After a man's name on the list: the rules' own pick, and one no longer on by the goal. */
export const rulesPickNote = `the ${rulesPick}`;
export const wentOffNote = "off by then";
export const settleWords = "Settle it";

/** What came of the last goal: settled by him, or gone from the list without him. */
export const settledWords = (goal: DubiousGoal, assister: string | null) => `${goalWords(goal)} settled: ${assister === null ? noAssistWords.toLowerCase() : `assist ${assister}`}.`;
export const goneWords = (goal: DubiousGoal) => `${goalWords(goal)} is off the list. It locked, or Sportmonks changed the goal.`;
/** A refusal about a goal no longer open, naming it. */
export const refusedWords = (goal: DubiousGoal, why: string) => `${goalWords(goal)}: ${why}`;

export const whereToCheckTitle = "Where to check, in this order";
/** The club a source is about, where the feed hasn't said which it is. */
export const scoringClubWords = "The scoring club";
export const onYouTubeWords = (channel: string) => `${channel} on YouTube`;
/** For a competition with no list yet. */
export const anyHighlightsWords = "Highlights on YouTube";
export const videoAfterWords = (after: string) => `the highlights, up about ${after} after full-time`;
export const opensOutsideGlyph = "↗";
/** What YouTube is searched for: the match's highlights, on the channel given. */
export const videoSearch = ({ home, away }: DubiousGoal, channel = "") => `${home.name} v ${away.name} highlights ${channel}`.trim();

const clubs = (club: string) => (club.endsWith("s") ? `${club}'` : `${club}'s`);

type ReadingList = {
  /** The quick written sources, by name only; `club` is the one the goal counts for. */
  written: (club: string) => readonly string[];
  videos: readonly { channel: string; videoAfter: string }[];
};

/** The other competitions' ids at Sportmonks, on the plan we pay for. */
const SCOTTISH_PREMIERSHIP = 501;
const BUNDESLIGA = 82;
const LALIGA = 564;
const SERIE_A = 384;

const SKY_REPORT = "Sky Sports match report, key moments";
const SKY_CHANNEL = "Sky Sports Football";

/** Where to check a goal, by competition, in the order Craig set (S24.19, S24.29): the quick written
 *  sources, then each channel whose highlights settle what they don't, up `videoAfter` full time. For a
 *  person to read: none is read by our code. */
const READING_LISTS: Readonly<Record<number, ReadingList>> = {
  [PREMIER_LEAGUE]: {
    written: (club) => ["@OfficialFPL on X", SKY_REPORT, `${clubs(club)} match report`, "The Premier League's matchweek blog, Reporting tab"],
    videos: [{ channel: SKY_CHANNEL, videoAfter: "25 minutes" }],
  },
  [SCOTTISH_PREMIERSHIP]: {
    written: () => [SKY_REPORT, "Sky Sports live blog, for TV games", "Both clubs' match reports, which can disagree", "STV"],
    videos: [
      { channel: SKY_CHANNEL, videoAfter: "an hour and a quarter" },
      { channel: "SPFL", videoAfter: "two and a half hours" },
    ],
  },
  [BUNDESLIGA]: {
    written: (club) => ["ZDFheute live ticker", "Sportschau live ticker, often the same text", `The local ${club} site's ticker`, "kicker"],
    videos: [{ channel: "Bundesliga", videoAfter: "20 minutes" }],
  },
  [LALIGA]: {
    written: (club) => ["laliga.com minute by minute, just before the goal", `${clubs(club)} match report (crónica)`, "FutbolFantasy's log", "Europa Press report on Infobae"],
    videos: [{ channel: "LaLiga", videoAfter: "20 minutes" }],
  },
  [SERIE_A]: {
    written: () => ["Corriere dello Sport live", "Tuttosport live blog, sometimes the same text", "Sky Sport Italia live blog"],
    videos: [
      { channel: "TNT Sports", videoAfter: "10 minutes" },
      { channel: "Serie A", videoAfter: "50 minutes" },
    ],
  },
};

/** A competition's list, or none for one Craig hasn't set a list for. */
export const readingListOf = (competitionId: number): ReadingList | undefined => READING_LISTS[competitionId];
