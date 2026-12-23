// When things happen, as every screen says it alike: times and days in the viewer's own zone,
// countdowns, gameweeks and seasons.

import { capitalised, LOCALE, LONDON_ZONE, partOf, TIME_PARTS, twelveHourOfParts } from "../../../convex/shared/moments";
import { DAY_MS, HOUR_MS, MINUTE_MS, seasonName, WEEK_MS } from "../../../convex/shared/time";
import type { RunAhead } from "../../../convex/waivers/runsAhead";

/** A gameweek by name, as its tick box and the fixtures' stepper say it. */
export const gameweekWords = (gameweek: number) => `Gameweek ${gameweek}`;
/** A gameweek, short, as a head says it: "GW9" (My team's header band, the player card). */
export const gameweekShort = (gameweek: number) => `GW${gameweek}`;
/** Beside a gameweek: the league's scoring start, and a gameweek the league doesn't play (League
 *  settings' Gameweeks widget, the commissioner's Gameweeks). */
export const scoringStartsWords = "Scoring starts";
export const notUsedWords = "Not used";
/** The season so far, as a panel names it (a player's season panel, the commissioner's Gameweeks). */
export const THIS_SEASON = "This season";
/** The next gameweek's deadline, as a label says it (the admin's test mode, the commissioner's Gameweeks). */
export const nextDeadlineWords = "Next deadline";
/** A table's Gameweek column head (the player card, My team's fixtures, Gameweeks). */
export const gameweekColumn = { short: "GW", long: "Gameweek" } as const;
/** When a waiver run or an offer's close falls in `gameweek`'s lock: after its last match, whose
 *  time isn't known ahead (Craig, 11 Nov 2026, on #1467 and #1492): "after GW12's last match". A
 *  line starting with it takes `capitalised` (convex/shared/moments.ts). */
export const afterLastMatchWords = (gameweek: number) => `after ${gameweekShort(gameweek)}'s last match`;

/** A season, short: "25/26" (the draft's list, Scouting, the player card, patch notes, a role card). */
export const seasonShortWords = (startYear: number) => `${String(startYear % 100).padStart(2, "0")}/${String((startYear + 1) % 100).padStart(2, "0")}`;

/** "in 1d 17h", "in 5h 12m", "in 12m": the two largest units, counted down a minute at a time. */
export function countdownWords(left: number): string {
  if (left < MINUTE_MS) return "in under a minute";
  const days = Math.floor(left / DAY_MS);
  const hours = Math.floor((left % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS);
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

const whenFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short", ...TIME_PARTS });
/** A time in the viewer's own zone, e.g. "Sat 17 Oct, 1pm": a deadline, a feed's last run. */
export function whenWords(at: number): string {
  const parts = whenFormat.formatToParts(at);
  return `${partOf(parts, "weekday")} ${partOf(parts, "day")} ${partOf(parts, "month")}, ${twelveHourOfParts(parts)}`;
}
const dayFormat = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" });
/** A day in the viewer's own zone, e.g. "20 Oct": when a letter was filed, or a report written. */
export const dayWords = (at: number) => dayFormat.format(at);
const dateFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short" });
/** A day with its weekday, in the viewer's own zone, e.g. "Tue 27 Oct": when an invite ends, the
 *  day of a league's game. */
export const dateWords = (at: number) => dateFormat.format(at);
const timeOfDayFormat = new Intl.DateTimeFormat(LOCALE, TIME_PARTS);
/** The time of day alone, 12-hour in the viewer's own zone: "3pm", "7.45pm", a kickoff or when a
 *  letter was filed. */
export const timeOfDayWords = (at: number) => twelveHourOfParts(timeOfDayFormat.formatToParts(at));
const ukTimeOfDayFormat = new Intl.DateTimeFormat(LOCALE, { ...TIME_PARTS, timeZone: LONDON_ZONE });
/** The time of day in the UK, whoever reads it: "6pm", on Home's Calendar, a UK month. */
export const ukTimeOfDayWords = (at: number) => twelveHourOfParts(ukTimeOfDayFormat.formatToParts(at));
const weekdayTimeFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short", ...TIME_PARTS });
/** A time within the week, in the viewer's own zone: "Thu 6pm", a kickoff or a waiver run. */
export function weekdayTimeWords(at: number): string {
  const parts = weekdayTimeFormat.formatToParts(at);
  return `${partOf(parts, "weekday")} ${twelveHourOfParts(parts)}`;
}
/** When something happened, in short: its day and time within the last week, "Sun 6.02pm", and its
 *  date before that, "20 Oct" (Home's Mail and news, My team's Mail and news). */
export const lastSeenWords = (at: number, now: number) => (now - at < WEEK_MS ? weekdayTimeWords(at) : dayWords(at));
/** The run that can first take a player, as a claim, the player card, Scouting or League home has it. */
export type FirstRun = RunAhead | null;
/** A claim in a league with no run times: no run takes it. */
export const noRunWords = "Not settling";
/** A run, short: "Wed 6pm", or "After GW12's last match". */
export const firstRunShort = (run: FirstRun) =>
  run === null ? noRunWords : run.skippedIf !== null ? capitalised(afterLastMatchWords(run.skippedIf)) : weekdayTimeWords(run.at);
const weekdayFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short" });
/** The day alone, in the viewer's own zone: "Sun", as a matchup tile's badge says a kickoff. */
export const weekdayWords = (at: number) => weekdayFormat.format(at);

/** At the page plate's far end (the approved pictures): the season, then the last gameweek the
 *  table counts, or the gameweek being played while one is live: "2026/27, after GW9",
 *  "2026/27, GW10", or the season alone before any result. */
export const seasonLineWords = (seasonStartYear: number, latest: { gameweek: number; live: boolean } | undefined) =>
  latest === undefined
    ? seasonName(seasonStartYear)
    : `${seasonName(seasonStartYear)}, ${latest.live ? gameweekShort(latest.gameweek) : `after ${gameweekShort(latest.gameweek)}`}`;
