import { AREAS, type Area } from "../lineup/pitch";
import { AREA_PLAYER_WORDS } from "../lineup/pitchWords";
import { LINE_NAMES } from "../shared/lineNames";
import type { LeagueRules } from "./leagueRulesShape";
import { forThisDraft, type LeagueSettings, type SettingsChange } from "./leagueSettingsPart";
import type { LeagueEvent } from "../schema";
import { andListWords, capitalised, twelveHourWords } from "../shared/moments";
import { sortedJson } from "../shared/sortedJson";
import { HOUR_MS, MINUTES_PER_HOUR, SECOND_MS, hoursWords } from "../shared/time";

// What a rule change's letter says: the parts that changed and from when, and each setting League
// settings shows from what to what (#3798). Moved from ../mail/letterWords.ts, which files it, as
// trades' own words are theirs (../trades/tradeShutWords.ts).

/** A line saying a setting changed, from `was` to `now`, each in words: "The bid order changes
 *  from reverse table order to rolling." Every line is written whole, so its words have one home. */
type Line = (was: string, now: string) => string;

// A setting of two values says the line for its new one.
const FORMAT_LINES: Record<LeagueSettings["format"], string> = {
  totalPoints: "The format changes from head-to-head to total points.",
  headToHead: "The format changes from total points to head-to-head.",
};
const DOUBLE_GAMEWEEK_LINES: Record<LeagueSettings["doubleGameweek"], string> = {
  bestMatch: "What counts in a double gameweek changes from both matches to the best match only.",
  bothMatches: "What counts in a double gameweek changes from the best match only to both matches.",
};
const WAIVER_ORDER_LINES: Record<LeagueSettings["waivers"]["order"], string> = {
  rotating: "The bid order changes from reverse table order to rolling.",
  reverseStandings: "The bid order changes from rolling to reverse table order.",
};
const UNDRAFTED_LINES: Record<LeagueSettings["draft"]["undrafted"], string> = {
  freeAgents: "Where undrafted players go changes from waivers to free agents.",
  waivers: "Where undrafted players go changes from free agents to waivers.",
};
const TIE_BREAK_WORDS: Record<LeagueSettings["tieBreaks"][number], string> = { pointsFor: "points for", headToHead: "head-to-head", pointsAgainst: "points against" };
const TRADE_REVIEW_WORDS: Record<LeagueSettings["trades"]["review"], string> = { none: "none", veto: "a veto by the commissioner", vote: "a vote of the league" };

const noLimit = (most: number | null) => (most === null ? "no limit" : String(most));

/** A pick's clock as a manager says it: "45 seconds", "2 minutes", "an hour". */
export function clockWords(seconds: number): string {
  const ms = seconds * SECOND_MS;
  if (ms % HOUR_MS === 0) return hoursWords(ms);
  if (seconds % MINUTES_PER_HOUR === 0) return seconds === MINUTES_PER_HOUR ? "a minute" : `${seconds / MINUTES_PER_HOUR} minutes`;
  return `${seconds} seconds`;
}

const runsWords = (runs: LeagueSettings["waivers"]["runs"]) =>
  runs.length === 0 ? "none" : andListWords(runs.map(({ day, hour, minute }) => `${capitalised(day)} ${twelveHourWords(hour, minute)}`));

/** One line for each area whose number changed: "The fewest defenders in the squad changes from 3 to 4." */
const byAreaWords = (line: (area: Area) => Line, was: (area: Area) => number, now: (area: Area) => number) =>
  AREAS.filter((area) => was(area) !== now(area)).map((area) => line(area)(String(was(area)), String(now(area))));

/** One line for each field of a setting that changed, its value in words. */
function fieldWords<Value extends object>(was: Value, now: Value, lines: { [Field in keyof Value]: [Line, (value: Value[Field]) => string] }): string[] {
  return (Object.keys(lines) as (keyof Value)[])
    .filter((field) => sortedJson(was[field]) !== sortedJson(now[field]))
    .map((field) => lines[field][0](lines[field][1](was[field]), lines[field][1](now[field])));
}

/** A field of two values, whose line is its new value's. */
const twoWay = <Value extends string>(lines: Record<Value, string>): [Line, (value: Value) => string] => [(_was, now) => lines[now as Value], (value) => value];

/** Each setting's lines, from what it was to what it is now. */
const SETTING_LINES: { [Setting in keyof LeagueSettings]-?: (was: Exclude<LeagueSettings[Setting], undefined>, now: Exclude<LeagueSettings[Setting], undefined>) => string[] } = {
  format: (_was, now) => [FORMAT_LINES[now]],
  deadline: (was, now) => [`The deadline changes from ${was.minutesBeforeFirstKickoff} minutes to ${now.minutesBeforeFirstKickoff} minutes before the first kick-off.`],
  doubleGameweek: (_was, now) => [DOUBLE_GAMEWEEK_LINES[now]],
  tieBreaks: (was, now) => {
    const order = (breaks: typeof was) => breaks.map((tieBreak) => TIE_BREAK_WORDS[tieBreak]).join(", then ");
    return [`The tie-break order changes from ${order(was)} to ${order(now)}.`];
  },
  gamesPerGameweek: (was, now) => [`The number of games each gameweek changes from ${was} to ${now}.`],
  squadMaximum: (was, now) => [`The most players in a squad changes from ${noLimit(was)} to ${noLimit(now)}.`],
  minimumByArea: (was, now) =>
    byAreaWords((area) => (from, to) => `The fewest ${AREA_PLAYER_WORDS[area]} in the squad changes from ${from} to ${to}.`, (area) => was?.[area] ?? 0, (area) => now?.[area] ?? 0),
  maxPerClub: (was, now) => [`The most players from one club changes from ${noLimit(was)} to ${noLimit(now)}.`],
  areaLimits: (was, now) => [
    ...byAreaWords((area) => (from, to) => `The fewest ${AREA_PLAYER_WORDS[area]} starting changes from ${from} to ${to}.`, (area) => was[area].minimum, (area) => now[area].minimum),
    ...byAreaWords((area) => (from, to) => `The most ${AREA_PLAYER_WORDS[area]} starting changes from ${from} to ${to}.`, (area) => was[area].maximum, (area) => now[area].maximum),
  ],
  // A classic league's, by the position a manager sees: "The fewest DEF starting changes from 3 to 4."
  lineLimits: (was, now) =>
    ([["minimum", "fewest"], ["maximum", "most"]] as const).flatMap(([end, words]) =>
      LINE_NAMES.filter((line) => was[line][end] !== now[line][end]).map((line) => `The ${words} ${line} starting changes from ${was[line][end]} to ${now[line][end]}.`),
    ),
  draft: (was, now) =>
    fieldWords(was, now, {
      pickSeconds: [(from, to) => `The time for each pick changes from ${from} to ${to}.`, clockWords],
      timeoutsBeforeAutoPick: [(from, to) => `Auto-pick changes from ${from} to ${to}.`, (missed) => (missed === null ? "never" : `after ${missed} missed ${missed === 1 ? "pick" : "picks"}`)],
      undrafted: twoWay(UNDRAFTED_LINES),
    }),
  trades: (was, now) =>
    fieldWords(was, now, {
      review: [(from, to) => `Trade review changes from ${from} to ${to}.`, (review) => TRADE_REVIEW_WORDS[review]],
      deadline: [(from, to) => `The trade deadline changes from ${from} to ${to}.`, (gameweek) => (gameweek === null ? "no deadline" : `after gameweek ${gameweek}`)],
    }),
  waivers: (was, now) =>
    fieldWords(was, now, {
      runs: [(from, to) => `When bids settle changes from ${from} to ${to}.`, runsWords],
      order: twoWay(WAIVER_ORDER_LINES),
    }),
};

/** Each part of a league's rules as a letter names it, the scoring, which letters filed before it
 *  became the site's (#354) name, and the odd team out, which those filed before the bye was
 *  dropped (S03.4) do. */
const RULES_PART_WORDS: Record<keyof LeagueRules | "scoring" | "oddTeamOut", string> = {
  format: "format",
  squad: "squad limits",
  areaLimits: "limits for each area",
  presets: "formations",
  classics: "classic formations",
  deadline: "deadline",
  doubleGameweek: "double gameweek rule",
  tieBreaks: "tie-breaks",
  oddTeamOut: "odd team out",
  gamesPerGameweek: "games each gameweek",
  waivers: "waivers",
  draft: "draft settings",
  trades: "trade settings",
  instructions: "team instructions",
  classic: "classic mode",
  lineLimits: "limits for each position",
  scoring: "scoring",
};

export const partWords = (part: string) => (Object.hasOwn(RULES_PART_WORDS, part) ? RULES_PART_WORDS[part as keyof typeof RULES_PART_WORDS] : part);

type RulesChanged = Extract<LeagueEvent, { kind: "rulesChanged" }>;

/** A rule change's subject, naming what changed before when, so a phone's cut-off keeps the parts
 *  (#4534): "Rule change: deadline, from gameweek 9", "Rule changes: deadline and trade settings,
 *  from gameweek 9", or for this draft, where the change counts for it at once (#4450), and from
 *  the gameweek too where some parts wait or signings wait for a squad change (#4646). A format
 *  that counts from an earlier gameweek than the rest names both: "Rule changes: format and
 *  deadline, from gameweeks 22 and 23" (#4637). */
export function rulesChangedSubject(event: RulesChanged): string {
  const { changed, forDraft = [], signingsWait } = event;
  const which = forThisDraft(changed, forDraft);
  const gameweeks = [...new Set([...waitingParts(event).map(({ gameweek }) => gameweek), ...(signingsWait ? [event.fromGameweek] : [])])];
  const from = gameweeks.length === 1 ? `from gameweek ${gameweeks[0]}` : `from gameweeks ${andListWords(gameweeks.map(String))}`;
  const when = which === "none" ? from : which === "all" && !signingsWait ? "for this draft" : `for this draft and ${from}`;
  const parts = [...forDraft, ...changed.filter((part) => !forDraft.includes(part))];
  return `${parts.length === 1 ? "Rule change" : "Rule changes"}: ${andListWords(parts.map(partWords))}, ${when}`;
}

/** The parts of a change that wait for a gameweek, by the gameweek, earliest first: a format with
 *  one of its own (`formatFrom`; #4637), then the rest. */
function waitingParts({ changed, forDraft = [], fromGameweek, formatFrom }: RulesChanged): { parts: string[]; gameweek: number }[] {
  const later = changed.filter((part) => !forDraft.includes(part));
  const early: string[] = formatFrom === undefined ? [] : later.filter((part) => part === "format");
  const groups = [
    { parts: early, gameweek: formatFrom ?? fromGameweek },
    { parts: later.filter((part) => !early.includes(part)), gameweek: fromGameweek },
  ];
  return groups.filter(({ parts }) => parts.length > 0);
}

/** Who changed what, and from when: "Ann changed the league's draft settings, for this draft, and
 *  its format, from gameweek 9.", the parts that count for this draft first (#4450), and a format
 *  that counts from an earlier gameweek before the rest: "Ann changed the league's format, from
 *  gameweek 22, and its deadline, from gameweek 23." (#4637). Then, where signings wait for a squad
 *  change, when they take it: "The new squad limits count for signings from gameweek 9." (#4646). */
function changedWords(event: RulesChanged, who: string): string {
  const { forDraft = [], signingsWait, fromGameweek } = event;
  const now = forDraft.length === 0 ? [] : [`${andListWords(forDraft.map(partWords))}, for this draft`];
  const then = waitingParts(event).map(({ parts, gameweek }) => `${andListWords(parts.map(partWords))}, from gameweek ${gameweek}`);
  const signings = signingsWait ? ` The new ${partWords("squad")} count for signings from gameweek ${fromGameweek}.` : "";
  return `${who} changed the league's ${[...now, ...then].join(", and its ")}.${signings}`;
}

/** "Ann changed the league's scoring and deadline, from gameweek 9. The scoring changed for Goals
 *  scored and Assists, and points are now whole numbers only.", then a line for each setting that
 *  changed, from what to what (#3798). */
export function rulesChangedBody(event: RulesChanged, who: string): string {
  const changed = changedWords(event, who);
  const details = [
    ...(event.categories ? [`the scoring changed for ${andListWords(event.categories)}`] : []),
    ...(event.wholePointsOnly === undefined ? [] : [event.wholePointsOnly ? "points are now whole numbers only" : "points can now be fractions"]),
  ];
  const said = details.length === 0 ? changed : `${changed} ${capitalised(details.join(", and "))}.`;
  const lines = settingsChangeWords(event.was, event.now);
  return lines.length === 0 ? said : `${said}\n\n${lines.join("\n")}`;
}

/** Every line saying what changed, in League settings' order: none for a letter filed before
 *  `was` and `now` were (#3798). */
function settingsChangeWords(was: SettingsChange | undefined, now: SettingsChange | undefined): string[] {
  if (was === undefined || now === undefined) return [];
  return (Object.keys(SETTING_LINES) as (keyof LeagueSettings)[]).flatMap((setting) => {
    const [before, after] = [was[setting], now[setting]];
    if (before === undefined || after === undefined) return [];
    return (SETTING_LINES[setting] as (was: unknown, now: unknown) => string[])(before, after);
  });
}
