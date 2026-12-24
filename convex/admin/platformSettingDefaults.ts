// The platform's settings before the admin sets them, and why a value is refused (spec/15, #1555).
// Pure, with no Convex functions, so the browser's preview can show the defaults too.

import type { Infer } from "convex/values";
import type { platformSettingName } from "../schema";
import { FEED_NAMES, FEED_SCHEDULES, FEEDS, lateAfterMs, lateAfterSetting, type LateAfterSetting } from "../football/feed/feedSchedule";
import { MINUTE_MS } from "../shared/time";

export type SettingName = Infer<typeof platformSettingName>;

/** Every platform setting, as the admin's dashboard shows and saves them: the numbers, and whether
 *  cards show Sportmonks' photos (S12.46). */
export type PlatformSettings = Record<SettingName, number> & { showPlayerPhotos: boolean };

/** How long after full time a match's stats stay open to corrections (spec/07), until set. */
const DEFAULT_STAT_CORRECTION_WINDOW_MINUTES = 60;

/** How long after full time a match with a dubious goal waits for the admin (spec/24 `S24.22`, spec/15
 *  `S15.13`), until set. */
const DEFAULT_DUBIOUS_GOALS_LOCK_HOURS = 3;

/** How many scouts each team has (spec/19, Scouts: "3 scouts, a number the site sets"), until set. */
export const DEFAULT_SCOUTS_PER_TEAM = 3;

/** League home's matchday mode (spec/12, League home) runs from this many hours before a
 *  matchday's first kickoff to this many after its last final whistle ("hours the site can
 *  tune"), until set. */
const DEFAULT_MATCHDAY_HOURS_BEFORE = 3;
const DEFAULT_MATCHDAY_HOURS_AFTER = 2;

/** The shortest expected gap the admin can set (S15.10): 0 would make a feed Late at once (Craig,
 *  on #2872: "at least 1 minute"). */
const FEWEST_LATE_AFTER_MINUTES = 1;

/** Each feed's expected gap in minutes (S15.10), until set: its schedule's interval and grace, as
 *  lateness was judged before the admin could set it. A feed no cron runs can't be late, so its
 *  gap is never read, and holds the shortest only so the settings still save. */
const DEFAULT_LATE_AFTER_MINUTES = Object.fromEntries(
  FEEDS.map((feed) => {
    return [lateAfterSetting(feed), lateAfterMs(FEED_SCHEDULES[feed]) / MINUTE_MS];
  }),
) as Record<LateAfterSetting, number>;

/** Each setting until the admin sets it. */
export const FIRST_PLATFORM_SETTINGS: PlatformSettings = {
  statCorrectionWindowMinutes: DEFAULT_STAT_CORRECTION_WINDOW_MINUTES,
  dubiousGoalsLockHours: DEFAULT_DUBIOUS_GOALS_LOCK_HOURS,
  scoutsPerTeam: DEFAULT_SCOUTS_PER_TEAM,
  matchdayHoursBefore: DEFAULT_MATCHDAY_HOURS_BEFORE,
  matchdayHoursAfter: DEFAULT_MATCHDAY_HOURS_AFTER,
  ...DEFAULT_LATE_AFTER_MINUTES,
  /** On until the admin turns it off (S12.46). */
  showPlayerPhotos: true,
};

/** The fewest each setting can be: 0, but for an expected gap's 1 minute. */
export const settingFewest = (name: SettingName): number =>
  name in DEFAULT_LATE_AFTER_MINUTES ? FEWEST_LATE_AFTER_MINUTES : 0;

/** Why a setting is refused, as the admin is told it. */
export const settingRefusals: Record<SettingName, (value: number) => string> = {
  statCorrectionWindowMinutes: (value) => `The stat-correction window is a whole number of minutes, 0 or more, not ${value}.`,
  dubiousGoalsLockHours: (value) => `The dubious goals lock is a whole number of hours, 0 or more, not ${value}.`,
  scoutsPerTeam: (value) => `A team's scouts are a whole number, 0 or more, not ${value}.`,
  matchdayHoursBefore: (value) => `Matchday mode's hours before are a whole number, 0 or more, not ${value}.`,
  matchdayHoursAfter: (value) => `Matchday mode's hours after are a whole number, 0 or more, not ${value}.`,
  ...(Object.fromEntries(
    FEEDS.map((feed) => [
      lateAfterSetting(feed),
      (value: number) => `The expected gap of ${FEED_NAMES[feed].name}, from ${FEED_NAMES[feed].source}, is a whole number of minutes, ${FEWEST_LATE_AFTER_MINUTES} or more, not ${value}.`,
    ]),
  ) as Record<LateAfterSetting, (value: number) => string>),
};
