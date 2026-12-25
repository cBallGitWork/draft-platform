import type { SettingName } from "../../../convex/admin/platformSettingDefaults";
import type { ApproveMode } from "../../../convex/positions/positions";
import { FEED_NAMES, type Feed, type LateAfterSetting } from "../../../convex/football/feed/feedSchedule";
import { MINUTES_PER_HOUR } from "../../../convex/shared/time";
import { feedColumns } from "../feedsTab/words";

// The Settings tab's words (spec/06, spec/15; docs/design/approved/admin/1440-settings.png).

export { saveWords } from "../words";
export const settingsSavedWords = "Saved.";

export const modeTitle = "Positions from starts";
/** Craig's names for the two ways (10 Dec 2026). */
export const switchModeWords: Record<ApproveMode, string> = {
  proposals: "I check them first",
  countAtOnce: "Use them straight away",
};
export const modeWords = "Straight away also uses every position now waiting, in every league.";
/** Asked before the switch to straight away, which settles the whole queue at once. */
export const countAtOnceAsked = { question: "Use every position now waiting, in every league?", yes: "Use them" };

export const thresholdsTitle = "When positions change";
export const flagAfterLabel = "Flag after, starts in a row elsewhere";
export const removeAfterLabel = "Remove after, starts in a row elsewhere";

export const siteSettingsTitle = "Site settings";
/** The settings Site settings holds; each feed's own is on Late feeds. */
export const siteSettingLabels: Record<Exclude<SettingName, LateAfterSetting>, string> = {
  statCorrectionWindowMinutes: "Stat corrections, minutes after full time",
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
  minutes: { short: "Late after, minutes", long: "Minutes with no data before it's late" },
  length: { short: "That's", long: "The same time in hours" },
} as const;
/** A feed's box, named for screen readers as its row and column say it. */
export const lateAfterLabel = (feed: Feed) => `${FEED_NAMES[feed].name}: ${lateFeedColumns.minutes.short.toLowerCase()}`;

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

const linesWords = (lines: readonly number[]) =>
  lines.length === 1 ? `line ${lines[0]}` : `lines ${lines.slice(0, -1).join(", ")} and ${lines[lines.length - 1]}`;
/** Said once a ranking is uploaded, with the lines skipped for players who have left (S04.9). */
export const rankingUploadedWords = (skippedLines: readonly number[]) =>
  skippedLines.length === 0 ? "Uploaded." : `Uploaded. ${countOf(skippedLines.length, "line")} skipped, no longer in the Premier League: ${linesWords(skippedLines)}.`;
/** Said when a file is refused for its bad lines, which are listed under it (S04.8). */
export const rankingRefusedWords = (fileName: string, count: number, held: boolean) =>
  `${fileName} refused, ${countOf(count, "line")} to fix.${held ? " The ranking above stays." : ""}`;
export const rankingProblemsLabel = "Lines to fix";
export const rankingProblemColumns = {
  line: { short: "Line", long: "Line in the file" },
  problem: { short: "Problem", long: "What to fix on it" },
} as const;

function countOf(count: number, one: string) {
  return `${count} ${count === 1 ? one : `${one}s`}`;
}
/** Minutes typed, as hours and minutes: "6 hours 30 minutes"; nothing for no whole number. */
export function lengthWords(typed: string): string {
  const minutes = Number(typed);
  if (typed.trim() === "" || !Number.isInteger(minutes) || minutes < 1) return "";
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const left = minutes % MINUTES_PER_HOUR;
  return [hours > 0 ? countOf(hours, "hour") : "", left > 0 ? countOf(left, "minute") : ""].filter((part) => part !== "").join(" ");
}
