// What the scouts say on screen (#375, spec/19 Scouts), in one place for Craig to change. Why the
// server refused a scout is in convex/scouting/scoutWords.ts (`scoutRefusals`), and reaches the
// screen as is.

import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { hoursLeftWords } from "../../draft/words";
import { dayWords, whenWords } from "../../shared/when/words";

/** The card's action, and how many of the team's scouts are free (SPEC.md Glossary, Craig, 18 Nov
 *  2026: "Get a scout report", "2 of 3 left"). */
export const sendScoutWords = "Get a scout report";
/** The same on Compare, whose two players each could be meant. */
export const scoutNamedWords = (name: string) => `Scout ${name}`;
export const freeScoutsWords = (free: number, scouts: number) => `${free} of ${scouts} left`;
/** Under the action, what a scout gets you and when, always shown (Craig, 18 Nov 2026, on #2655;
 *  spec/19, The report and Role stars), the wait said before he is sent (the second playtest,
 *  #5031): convex/scouting/scouts.ts's `SCOUT_TRIP_MS`, which tests/src/playerCard/scouts.test.tsx
 *  holds these to. */
export const scoutExplained = "A scout writes you a report on him in 24 hours and shows you his role stars for the rest of the season.";
/** The same in a classic league, which has no role stars (spec/22 `S22.8`). */
export const scoutReportOnlyExplained = "A scout writes you a report on him in 24 hours.";
export const sendScoutFailedWords = "Couldn't get a scout report. Try again.";

/** The card's report panel (spec/19, The report; Craig, 6 Nov 2026, on #375): his newest report,
 *  dated, and the older ones under it. */
export const SCOUT_REPORT_TITLE = "Scout report";
export const reportDayWords = dayWords;
/** A scout out on him now, and when his report is in. */
export const scoutOutWords = (dueAt: number) => `Scout out: report in ${whenWords(dueAt)}`;
export const noReportWords = "Not scouted";
/** The approved card's "Older report, 12 Oct", which opens it. */
export const olderReportWords = (writtenAt: number) => `Older report, ${dayWords(writtenAt)}`;

/** Scouting's Scouts panel (the approved Scouting picture; Craig, 6 Nov 2026, on #375): each of the
 *  team's scouts, out with the time left, back with a report in, or free; then the team's other
 *  reports. */
export const SCOUTS_TITLE = "Scouts";
export const scoutsOutWords = (out: number, scouts: number) => `${out} of ${scouts} out`;
export const scoutNumberWords = (number: number) => `Scout ${number}`;
export const outOnWords = (name: string) => `Out on ${name}`;
export const reportInSoonWords = (left: string) => `report in ${left}`;
/** A scout's time left, to the minute (#1567): "35m" under an hour, then "5h 12m", then "1d 4h". */
export function minutesLeftWords(left: number): string {
  const ms = Math.max(0, left);
  if (ms < HOUR_MS) return `${Math.ceil(ms / MINUTE_MS)}m`;
  return hoursLeftWords(ms);
}
export const reportInOnWords = (name: string) => `Report in on ${name}`;
/** A scout back with no report: his player left the Premier League while he was out (BG-220). */
export const backFromWords = (name: string) => `Back from ${name}`;
export { leftLeagueWords as playerLeftWords } from "../../shared/words";
export const freeScoutWords = "Free: get a report from a player's panel";
export const readWords = "Read ›";
export const readNamedLabel = (name: string, writtenAt: number) => `Read the report on ${name}, ${dayWords(writtenAt)}`;
export const earlierReportWords = (name: string, writtenAt: number) => `Report on ${name}, ${dayWords(writtenAt)}`;
export const reportsListLabel = "Your team's earlier reports";
export const loadingScoutsWords = "Loading your scouts…";
/** The report opened from the panel: whom, when, and its two actions. */
export const reportTitle = (name: string) => `Report: ${name}`;
export const writtenWords = (writtenAt: number) => `Written ${dayWords(writtenAt)}`;
export const scoutAgainWords = "Scout him again";
export const closeReportLabel = "Close the report";
