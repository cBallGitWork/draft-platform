import type { SettingName } from "../../../convex/admin/platformSettingDefaults";
import type { ApproveMode } from "../../../convex/positions/positions";
import { DAILY_RUN_UK_HOUR, FEED_NAMES, FEED_SCHEDULES, type Every, type Feed, type LateAfterSetting } from "../../../convex/football/feed/feedSchedule";
import { MINUTES_PER_HOUR } from "../../../convex/shared/time";
import { feedColumns } from "../feedsTab/words";

// The Settings tab's words (spec/06, spec/15; docs/design/approved/admin/1440-settings.png).

export { saveWords } from "../words";
export { savedNoteWords as settingsSavedWords } from "../../shared/controls/words";

export const modeTitle = "Positions from starts";
/** Craig's names for the two ways (10 Dec 2026). */
export const switchModeWords: Record<ApproveMode, string> = {
  proposals: "I check them first",
  countAtOnce: "Use them straight away",
};
export const modeWords =
  "We work out positions from where each player starts. Check first: they're used once you OK them. Straight away: they're used at once, and only changes come to you.";
/** Asked before the switch to straight away, which settles the whole queue at once. */
export const countAtOnceAsked = { question: "Use every position now waiting, in every league?", yes: "Use them" };

export const thresholdsTitle = "When positions change";
export const flagAfterLabel = "Flag after, starts in a row elsewhere";
export const removeAfterLabel = "Remove after, starts in a row elsewhere";

export const siteSettingsTitle = "Site settings";
/** The settings Site settings holds; each feed's own is on Late feeds. */
export const siteSettingLabels: Record<Exclude<SettingName, LateAfterSetting>, string> = {
  statCorrectionWindowMinutes: "Stat corrections, hours after full time",
  dubiousGoalsLockHours: "Dubious goals lock, hours after full time",
  scoutsPerTeam: "Scouts per team",
  matchdayHoursBefore: "Matchday mode, hours before the first kick-off",
  matchdayHoursAfter: "Matchday mode, hours after the last whistle",
};
/** The tick box that turns Sportmonks' photos off on every card (S12.46), as Craig worded it. */
export const showPlayerPhotosLabel = "Show player photos, from Sportmonks";

export const lateFeedsTitle = "Late feeds";
export const lateFeedsHint = "With no data for this long, you get an email";
export const lateFeedColumns = {
  feed: { short: "Feed", long: "Feed" },
  source: { short: "From", long: feedColumns.source.long },
  runs: { short: "Runs", long: "How often it runs" },
  minutes: { short: "Late after, minutes", long: "Minutes with no data before it's late" },
  length: { short: "That's", long: "The same time in hours" },
} as const;
const inMatchesWords = "Each minute, during matches";
const everyWords = (every: Every) => `Every ${"hours" in every ? `${every.hours} hours` : `${every.minutes} minutes`}`;
/** How often each feed runs, its schedule in convex/football/feed/feedSchedule.ts. */
export const feedRunsWords: Record<Feed, string> = {
  matchStats: everyWords(FEED_SCHEDULES.matchStats.every),
  teamSheets: "Each minute, the hour before a match",
  teamStats: inMatchesWords,
  thresholdSteps: inMatchesWords,
  sportmonks: everyWords(FEED_SCHEDULES.sportmonks.every),
  sportmonksLive: inMatchesWords,
  sportmonksPositions: `Daily, ${DAILY_RUN_UK_HOUR}am`,
};

/** A feed's box, named for screen readers as its row and column say it. */
export const lateAfterLabel = (feed: Feed) => `${FEED_NAMES[feed].name}: ${lateFeedColumns.minutes.short.toLowerCase()}`;

const countOf = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

export const rankingTitle = "Draft ranking";
export const rankingAside = "Every league's auto-pick";
export const playersRankedLabel = "Players ranked";
export const uploadedLabel = "Uploaded";
export const neverUploadedWords = "Never";
export const rankingHint = "Download the players, type in the ranks and upload the same file. Anyone without a rank goes by last season's points.";
export const downloadPlayersWords = "Download the players";
/** The upload button's words, before the first ranking and after. */
export const uploadRankingWords = (held: boolean) => (held ? "Upload a new ranking" : "Upload a ranking");
/** The name the file of every player saves as. */
export const playersFileName = "players-to-rank.csv";

// A file's lines are its rows, as a spreadsheet numbers them ("line" is the pitch's, SPEC.md Glossary).
const rowsWords = (rows: readonly number[]) => (rows.length === 1 ? `row ${rows[0]}` : `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`);
/** Said once a ranking is uploaded, with the rows skipped for players who have left (S04.9). */
export const rankingUploadedWords = (skippedRows: readonly number[]) =>
  skippedRows.length === 0 ? "Uploaded." : `Uploaded. ${skippedRows.length} skipped, no longer in the Premier League: ${rowsWords(skippedRows)}.`;
/** Said when a file is refused for its bad rows, which are listed under it (S04.8). */
export const rankingRefusedWords = (fileName: string, count: number, held: boolean) =>
  `${fileName} refused, ${countOf(count, "row")} to fix.${held ? " The ranking above stays." : ""}`;
export const rankingProblemsLabel = "Rows to fix";
export const rankingProblemColumns = {
  line: { short: "Row", long: "Row in the file" },
  problem: { short: "Problem", long: "What to fix" },
} as const;

/** Each competition's booking limits (S05.60): how many bookings bring a ban, and by when. */
export const bookingLimitsTitle = "Booking limits";
export const bookingLimitColumns = {
  bookings: { short: "Bookings", long: "Bookings that bring a ban" },
  banMatches: { short: "Matches banned", long: "Matches the ban lasts" },
  byClubMatch: { short: "By their league match", long: "By the club's league match" },
  remove: { short: "", long: "Remove the limit" },
} as const;
export const noBookingLimitsWords = "No limits set";
/** Why a competition's limits aren't saved: they were changed elsewhere after he started editing (#4356). */
export const bookingLimitsOvertakenWords = "These limits were changed elsewhere, so yours weren't saved. Reload and make your change again.";
/** In a limit's match box left empty: it holds at any time in the season. */
export const anyMatchWords = "Any";
export const addBookingLimitWords = "Add a limit";
/** The ✕ that takes a limit off: "Remove Premier League, 5 bookings", or its row while its bookings are blank. */
export const removeBookingLimitLabel = (competition: string, row: number, bookings: string) =>
  `Remove ${competition}, ${bookings.trim() === "" ? `limit ${row + 1}` : countOf(Number(bookings), "booking")}`;
/** A limit's box, named for screen readers by its competition, row and column. */
export const bookingLimitLabel = (competition: string, row: number, column: Exclude<keyof typeof bookingLimitColumns, "remove">) =>
  `${competition}, limit ${row + 1}: ${bookingLimitColumns[column].long.toLowerCase()}`;

/** Minutes typed, as hours and minutes: "6 hours 30 minutes"; nothing for no whole number. */
export function lengthWords(typed: string): string {
  const minutes = Number(typed);
  if (typed.trim() === "" || !Number.isInteger(minutes) || minutes < 1) return "";
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const left = minutes % MINUTES_PER_HOUR;
  return [hours > 0 ? countOf(hours, "hour") : "", left > 0 ? countOf(left, "minute") : ""].filter((part) => part !== "").join(" ");
}
