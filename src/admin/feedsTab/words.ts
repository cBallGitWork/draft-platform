// The Feeds tab's words (#35, #2272; spec/15; docs/design/approved/admin-feeds).

import type { FeedState } from "../../../convex/admin/feedState";
import { categoryName } from "../../../convex/scoring/categories";
import { feedNameOf } from "../../../convex/football/feed/feedSchedule";
import { capitalised, LOCALE } from "../../../convex/shared/moments";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { versusWords } from "../../shared/match/words";
import { whenWords } from "../../shared/when/words";
import { fullTimeWords } from "../testGameweek/words";

export const feedsLoadingWords = "Loading the feeds…";
export const feedsTitle = "Feeds";
export const feedColumns = {
  feed: { short: "Feed", long: "Feed" },
  source: { short: "Source", long: "Where it comes from" },
  arrived: { short: "Last arrived", long: "When it last brought data" },
  state: { short: "State", long: "Whether it's on time" },
} as const;
/** A feed's row's name, a Sportmonks feed's with its competition's (#1414), and its source. */
export const feedNameWords = (...of: Parameters<typeof feedNameOf>) => {
  const { name, source } = feedNameOf(...of);
  return { name, source: capitalised(source) };
};
/** A feed's row button: its name, as it shows it (WCAG 2.5.3; S12.14), then what it does. */
export const openFeedLabel = (feed: string) => `${feed}: open it`;
export const feedStateWords: Record<FeedState, string> = {
  fine: "On time",
  betweenSeasons: "Between seasons",
  late: "Late",
  failing: "Failing",
  notRunningYet: "Not running yet",
};
export const neverWords = "Never";

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
/** From how long ago a time is said in days rather than hours. */
const DAYS_FROM_MS = 2 * DAY_MS;
/** How long before `now` a time was, in its largest whole unit: "3 minutes ago", "yesterday". */
export const agoWords = (at: number, now: number) => {
  const since = at - now;
  if (-since < HOUR_MS) return relative.format(Math.trunc(since / MINUTE_MS), "minute");
  if (-since < DAYS_FROM_MS) return relative.format(Math.trunc(since / HOUR_MS), "hour");
  return relative.format(Math.trunc(since / DAY_MS), "day");
};

/** The picked feed's panel. */
export const pickedFeedWords = { state: feedColumns.state.short, arrived: feedColumns.arrived.short, emailed: "Emailed you" };
export const lastErrorWords = (at: number) => `Last error, ${whenWords(at)}:`;

/** A match by its clubs, or by the feed's number for it while the football sync holds no such match. */
export const matchWords = (match: { home: string; away: string } | null, fixtureCode: number) =>
  match === null ? `Match ${fixtureCode}` : `${match.home} ${versusWords} ${match.away}`;
/** How many a panel lists, on its plate: "20+" once there are more. */
export const listedWords = (count: number, more: boolean) => (more ? `${count}+` : `${count}`);

export const behindTitle = "Not final";
export const behindColumns = {
  match: { short: "Match", long: "Match" },
  missing: { short: "No stats for", long: "Players with no stats yet" },
  fullTime: { short: fullTimeWords, long: fullTimeWords },
} as const;
export const noneBehindWords = "No match is overdue.";
/** Who holds a match up isn't read yet (#2194). */
export const missingToComeLabel = "Players with no stats: not shown yet";

export const correctionsTitle = "Corrections after the lock";
export const correctionColumns = {
  player: { short: "Player", long: "Player" },
  match: { short: "Match", long: "Match" },
  stat: { short: "Stat", long: "Stat" },
  change: { short: "Change", long: "What it was when the points locked, and now" },
  seen: { short: "Seen", long: "When the feed changed it" },
} as const;
export const noCorrectionsWords = "No corrections in the last 7 days.";
export const correctedPlayerWords = (player: string | null, playerCode: number) => player ?? `Player ${playerCode}`;
export const changeWords = ({ locked, sent }: { locked: number; sent: number }) => `${locked} to ${sent}`;
export const correctedStatWords = (stat: string) => categoryName(stat);

export const leaguesSkippedTitle = "Leagues skipped";
/** Which leagues a feed skipped isn't kept yet; he is emailed each one (S15.6). */
export const leaguesSkippedToCome = "Leagues a feed skipped: not shown yet";
