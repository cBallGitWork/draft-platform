import { AREAS, type Area } from "../lineup/pitch";
import { AREA_PLAYER_WORDS } from "../lineup/pitchWords";
import type { LeagueRules } from "../rules/leagueRulesShape";
import type { LeagueSettings, SettingsChange } from "../rules/leagueSettingsPart";
import type { LeagueEvent } from "../schema";
import { andListWords, capitalised, twelveHourWords } from "../shared/moments";
import { sortedJson } from "../shared/sortedJson";
import { HOUR_MS, MINUTES_PER_HOUR, SECOND_MS, hoursWords } from "../shared/time";

// What a rule change's letter says: the parts that changed and from when, and each setting League
// settings shows from what to what (#3798). Split from letterWords.ts, as trades' letters are
// (tradeLetterWords.ts).

/** "The format changes from head-to-head to total points." */
const changeWords = (name: string, was: string, now: string) => `${capitalised(name)} changes from ${was} to ${now}.`;

const FORMAT_WORDS: Record<LeagueSettings["format"], string> = { headToHead: "head-to-head", totalPoints: "total points" };
const DOUBLE_GAMEWEEK_WORDS: Record<LeagueSettings["doubleGameweek"], string> = { bothMatches: "both matches counting", bestMatch: "only the best match counting" };
const TIE_BREAK_WORDS: Record<LeagueSettings["tieBreaks"][number], string> = { pointsFor: "points for", headToHead: "head-to-head", pointsAgainst: "points against" };
const UNDRAFTED_WORDS: Record<LeagueSettings["draft"]["undrafted"], string> = { waivers: "waivers", freeAgents: "free agents" };
const TRADE_REVIEW_WORDS: Record<LeagueSettings["trades"]["review"], string> = { none: "nobody", veto: "the commissioner", vote: "the league" };
const WAIVER_ORDER_WORDS: Record<LeagueSettings["waivers"]["order"], string> = { reverseStandings: "reverse table order", rotating: "rotating" };

const noLimit = (most: number | null, words: (most: number) => string) => (most === null ? "no limit" : words(most));
const playersWords = (count: number) => `${count} ${count === 1 ? "player" : "players"}`;

/** A pick's clock as a manager says it: "45 seconds", "2 minutes", "an hour". */
function clockWords(seconds: number): string {
  const ms = seconds * SECOND_MS;
  if (ms % HOUR_MS === 0) return hoursWords(ms);
  if (seconds % MINUTES_PER_HOUR === 0) return seconds === MINUTES_PER_HOUR ? "a minute" : `${seconds / MINUTES_PER_HOUR} minutes`;
  return `${seconds} seconds`;
}

const runsWords = (runs: LeagueSettings["waivers"]["runs"]) =>
  runs.length === 0 ? "none" : andListWords(runs.map(({ day, hour, minute }) => `${capitalised(day)} ${twelveHourWords(hour, minute)}`));

/** One line for each area whose number changed: "The fewest defenders in the squad changes from 3 to 4." */
const byAreaWords = (name: (area: Area) => string, was: (area: Area) => number, now: (area: Area) => number) =>
  AREAS.filter((area) => was(area) !== now(area)).map((area) => changeWords(name(area), String(was(area)), String(now(area))));

/** One line for each field of a setting that changed. */
function fieldWords<Value extends object>(was: Value, now: Value, lines: { [Field in keyof Value]: [string, (value: Value[Field]) => string] }): string[] {
  return (Object.keys(lines) as (keyof Value)[])
    .filter((field) => sortedJson(was[field]) !== sortedJson(now[field]))
    .map((field) => changeWords(lines[field][0], lines[field][1](was[field]), lines[field][1](now[field])));
}

/** Each setting's lines, from what it was to what it is now. */
const SETTING_LINES: { [Setting in keyof LeagueSettings]: (was: LeagueSettings[Setting], now: LeagueSettings[Setting]) => string[] } = {
  format: (was, now) => [changeWords("the format", FORMAT_WORDS[was], FORMAT_WORDS[now])],
  deadline: (was, now) => [changeWords("the deadline", `${was.minutesBeforeFirstKickoff} minutes`, `${now.minutesBeforeFirstKickoff} minutes before the first kick-off`)],
  doubleGameweek: (was, now) => [changeWords("a double gameweek", DOUBLE_GAMEWEEK_WORDS[was], DOUBLE_GAMEWEEK_WORDS[now])],
  tieBreaks: (was, now) => {
    const order = (breaks: typeof was) => breaks.map((tieBreak) => TIE_BREAK_WORDS[tieBreak]).join(", then ");
    return [changeWords("the tie-break order", order(was), order(now))];
  },
  gamesPerGameweek: (was, now) => [changeWords("the number of games each gameweek", String(was), String(now))],
  squadMaximum: (was, now) => [changeWords("the biggest squad", noLimit(was, playersWords), noLimit(now, playersWords))],
  minimumByArea: (was, now) => byAreaWords((area) => `the fewest ${AREA_PLAYER_WORDS[area]} in the squad`, (area) => was?.[area] ?? 0, (area) => now?.[area] ?? 0),
  maxPerClub: (was, now) => [changeWords("the most from one club", noLimit(was, playersWords), noLimit(now, playersWords))],
  areaLimits: (was, now) => [
    ...byAreaWords((area) => `the fewest ${AREA_PLAYER_WORDS[area]} starting`, (area) => was[area].minimum, (area) => now[area].minimum),
    ...byAreaWords((area) => `the most ${AREA_PLAYER_WORDS[area]} starting`, (area) => was[area].maximum, (area) => now[area].maximum),
  ],
  draft: (was, now) =>
    fieldWords(was, now, {
      pickSeconds: ["the time for each pick", clockWords],
      timeoutsBeforeAutoPick: ["auto-pick", (missed) => (missed === null ? "never" : `after ${missed} missed picks`)],
      undrafted: ["where undrafted players go", (goTo) => UNDRAFTED_WORDS[goTo]],
    }),
  trades: (was, now) =>
    fieldWords(was, now, {
      review: ["who can stop a trade", (review) => TRADE_REVIEW_WORDS[review]],
      deadline: ["the trade deadline", (gameweek) => (gameweek === null ? "none" : `gameweek ${gameweek}`)],
    }),
  waivers: (was, now) =>
    fieldWords(was, now, {
      runs: ["when waivers settle", runsWords],
      order: ["the waiver order", (order) => WAIVER_ORDER_WORDS[order]],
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
  lineLimits: "classic mode's limits on the pitch",
  scoring: "scoring",
};

const partWords = (part: string) => (Object.hasOwn(RULES_PART_WORDS, part) ? RULES_PART_WORDS[part as keyof typeof RULES_PART_WORDS] : part);

/** "Ann changed the league's scoring and deadline, from gameweek 9. The scoring changed for Goals
 *  scored and Assists, and points are now whole numbers only.", then a line for each setting that
 *  changed, from what to what (#3798). */
export function rulesChangedBody(event: Extract<LeagueEvent, { kind: "rulesChanged" }>, who: string): string {
  const changed = `${who} changed the league's ${andListWords(event.changed.map(partWords))}, from gameweek ${event.fromGameweek}.`;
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
