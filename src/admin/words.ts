// What the admin's dashboard says, in one place for Craig to change in the pull request. Why the
// server refused a change reaches the screen as is.

import type { ChangeThresholds } from "../../convex/positions/positionChanges";
import { shownPosition, shownPositions } from "../../convex/positions/positionTables";
import { STARTS_FOR_A_POSITION, type ApproveMode, type PositionSource } from "../../convex/positions/positions";
import type { Availability } from "../../convex/availability/availability";
import type { FeedState } from "../../convex/admin/feedState";
import type { SettingName } from "../../convex/admin/platformSettingDefaults";
import type { Pattern } from "../../convex/football/clubColours";
import { FEED_NAMES, FEEDS, feedNameOf, lateAfterSetting, type LateAfterSetting } from "../../convex/shared/feedSchedule";
import { FEEDBACK_TITLE } from "../feedback/words";import { LOCALE } from "../../convex/shared/moments";
import { gameweekWords as gameweekTitle } from "../shared/when/words";
import { countInWords } from "../../convex/shared/numberWords";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../convex/shared/time";
import { confirmDeleteWords } from "../shared/controls/words";
import { versusWords } from "../shared/match/words";
import { whenWords } from "../shared/when/words";
import { READING_SITES, siteSearchUrl } from "./paths";
export { findLabel, findTitle, foundListLabel, noneFoundWords, searchingWords } from "../shared/words";

export const ADMIN_TITLE = "Admin dashboard";
export const loadingWords = "Loading the queue…";

/** The dashboard's tabs (#35, #357): the positions queue, the feeds page, and managers' feedback. */
export const adminTabsLabel = "Admin";
export const positionsTabWords = "Positions";
export const scoringTabWords = "Scoring";
export const feedsTabWords = "Feeds";
export const feedbackTabWords = FEEDBACK_TITLE;
export const availabilityTabWords = "Availability";

export const newSigningsTitle = "New signings";
export const newSigningsHint = "No starts yet. Each plays at his Premier League label until you confirm it.";
export const noNewSigningsWords = "No new signings.";
export const labelWords = (label: string) => `Label: ${label}`;
export const confirmWords = "Confirm";
export const confirmLabel = (name: string) => `Confirm ${name}'s label`;

export const waitingTitle = "Starts waiting for you";
const startsNeeded = `A position needs ${countInWords(STARTS_FOR_A_POSITION)} starts there.`;
export const waitingHints: Record<ApproveMode, string> = {
  proposals: `${startsNeeded} It counts once you approve it.`,
  countAtOnce: `${startsNeeded} It counts straight away.`,
};
export const noWaitingWords = "Nothing to approve.";
export const proposalsWords = (positions: readonly string[]) => `From his starts: ${shownPositions(positions)}`;
export const approveWords = "Approve";
export const approveLabel = (name: string) => `Approve ${name}'s starts`;

/** What flags a position, then removes it (spec/06, When positions change). */
const IN_A_ROW_ELSEWHERE = "starts in a row elsewhere";

export const changesTitle = "Position changes";
export const changesHint = ({ flagAfter, removeAfter }: ChangeThresholds) =>
  `A position from his starts is flagged after ${flagAfter} ${IN_A_ROW_ELSEWHERE} and removed after ${removeAfter}, checked between gameweeks. To keep one, set it by hand.`;
export const noChangesWords = "Nothing flagged or removed.";
export const flaggedTitle = "Flagged";
export const flaggedWords = (position: string, startsElsewhere: number) => `${shownPosition(position)}: ${startsElsewhere} ${IN_A_ROW_ELSEWHERE}`;
export const removedTitle = "Removed";
export const removedWords = (position: string) => `${shownPosition(position)} removed`;

export const clubTitle = "Approve a whole club";
export const clubLabel = "Club";
export const approveClubWords = "Approve the club";

/** Each club's colours (spec/15, #838): the queue of clubs with none, and setting any club's. */
export const uncolouredTitle = "Clubs with no colours";
export const uncolouredHint = "Their shirts and marks are white until you set them.";
export const noUncolouredWords = "Every club has its colours.";
export const coloursTitle = "Club colours";
export const coloursClubLabel = "Club to set";
export const primaryLabel = "Shirt";
export const secondaryLabel = "Trim";
export const patternLabel = "Pattern";
export const patternWords: Record<Pattern, string> = { plain: "Plain", stripes: "Stripes" };
export const saveColoursWords = "Save the colours";

export const modeTitle = "Positions from starts";
export const modeWords =
  "We work out positions from where each player starts. Check first: they're used once you OK them. Straight away: they're used at once, and only changes come to you.";
export const switchModeWords: Record<ApproveMode, string> = {
  proposals: "I check them first",
  countAtOnce: "Use them straight away",
};

export const thresholdsTitle = "When positions change";
export const flagAfterLabel = `Flag after this many ${IN_A_ROW_ELSEWHERE}`;
export const removeAfterLabel = `Remove after this many ${IN_A_ROW_ELSEWHERE}`;
export const saveThresholdsWords = "Save";

export const siteSettingsTitle = "Site settings";
export const siteSettingLabels: Record<SettingName, string> = {
  statCorrectionWindowMinutes: "Minutes after full time that stats can be corrected",
  scoutsPerTeam: "Scouts each team has",
  matchdayHoursBefore: "Hours matchday mode starts before the first kick-off",
  matchdayHoursAfter: "Hours matchday mode runs after the last match",
  // Each feed's expected gap (S15.10): with no data for longer, the feeds page says Late and you're emailed.
  ...(Object.fromEntries(
    FEEDS.map((feed) => [lateAfterSetting(feed), `Minutes with no data before ${FEED_NAMES[feed].name}, from ${FEED_NAMES[feed].source}, is late`]),
  ) as Record<LateAfterSetting, string>),
};
/** The tick box that turns Sportmonks' photos off on every card (S12.46), as Craig worded it. */
export const showPlayerPhotosLabel = "Show player photos, from Sportmonks";
export const saveSiteSettingsWords = "Save the settings";
export const siteSettingsLoadingWords = "Loading the settings…";

export const findHint = "Set or remove any player's positions. A position you set stays, and one you remove stays off, whatever his starts say.";
export const noPositionsWords = "No positions yet.";
/** A player with no positions counts towards one area's squad minimum, the admin's choice, until a
 *  feed places him (spec/06 `S06.1`). */
export const unplacedAreaLabel = (name: string) => `Where ${name} counts for the squad minimums until a feed places him`;
export const noAreaWords = "Nowhere";
export const sourceWords: Record<PositionSource, string> = { starts: "from his starts", label: "from his label", admin: "set by you" };
/** What follows where a held position came from: that it is unconfirmed, or flagged. */
export const unconfirmedNote = ", unconfirmed";
export const flaggedNote = (startsElsewhere: number) => `, flagged: ${startsElsewhere} ${IN_A_ROW_ELSEWHERE}`;
export const removeLabel = (position: string, name: string) => `Remove ${shownPosition(position)} from ${name}`;
export const setLabel = (name: string) => `Position to give ${name}`;
export const setWords = "Set";
export const removeWords = "Remove";
export const positionsListLabel = (name: string) => `${name}'s positions`;

/** Where to read up on a player, as a web search on one site each: nothing is fetched (spec/06). */
export const readingLinks = (fullName: string) => [
  { label: "Transfermarkt", href: siteSearchUrl(READING_SITES.transfermarkt, fullName) },
  { label: "FotMob", href: siteSearchUrl(READING_SITES.fotMob, fullName) },
  { label: "Understat", href: siteSearchUrl(READING_SITES.understat, fullName) },
];

// The feeds page (#35; spec/15 The admin).

export const feedsLoadingWords = "Loading the feeds…";
export const feedsTitle = "Feeds";
export const feedsHint = "A late or failing feed needs you. Nothing else warns you when one stops.";
export const feedColumns = {
  feed: { short: "Feed", long: "Feed, and where it comes from" },
  arrived: { short: "Last arrived", long: "When it last brought data" },
  state: { short: "State", long: "Whether it's on time" },
} as const;
/** A feed's row's name and source: a Sportmonks feed's with its competition's name (#1414). */
export const feedNameWords = feedNameOf;
export const feedStateWords: Record<FeedState, string> = {
  fine: "On time",
  betweenSeasons: "Between seasons",
  late: "Late",
  failing: "Failing",
  notRunningYet: "Not running yet",
  notScheduled: "Not scheduled: run by hand",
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
export const lastErrorWords = (at: number) => `Last error, ${whenWords(at)}:`;

/** A match by its clubs' names, or null while the football sync holds no such match. */
type MatchName = { home: string; away: string } | null;

/** A match by its clubs, or by FPL's code for it while the football sync holds no such match. */
export const matchWords = (match: MatchName, fixtureCode: number) =>
  match === null ? `Match ${fixtureCode}` : `${match.home} ${versusWords} ${match.away}`;

export const behindTitle = "Scoring behind";
export const noneBehindWords = "No match is behind. Every one had all its stats in time.";
export const behindWords = (count: number, more: boolean) => ({
  figure: more ? `${count}+` : `${count}`,
  after: ` ${count === 1 && !more ? "match is" : "matches are"} still not final after the correction window. A feed is missing a player's stats, so the points can't lock.`,
});
export const fullTimeWords = (at: number) => `Full time ${whenWords(at)}`;

export const correctionsTitle = "Corrections after the lock";
export const correctionsHint = "A feed changed a stat after the match's points locked. The points didn't change.";
export const noCorrectionsWords = "No stat has changed after a lock in the last 7 days.";
export const moreCorrectionsWords = (shown: number) => `Showing the newest ${shown}.`;
const playerWords = (player: string | null, playerCode: number) => player ?? `Player ${playerCode}`;
/** A correction's heading: whose stat, in which match. */
export const correctionOfWords = (player: string | null, playerCode: number, match: MatchName, fixtureCode: number) =>
  `${playerWords(player, playerCode)}, ${matchWords(match, fixtureCode)}`;
export const changeWords = ({ stat, locked, sent }: { stat: string; locked: number; sent: number }) => `${stat}: locked at ${locked}, sent ${sent}`;
export const seenWords = (at: number) => `Seen ${whenWords(at)}`;

/** The Feedback tab (#357): what managers sent from the top bar. */
export const feedbackListTitle = "Feedback from managers";
export const feedbackLoadingWords = "Loading the feedback…";
export const noFeedbackWords = "No feedback yet.";
/** Past the newest the list shows, said as the late corrections say it. */
export const moreFeedbackWords = moreCorrectionsWords;
/** A message's own controls (#395, S15.7): mark it read, or delete it after a yes. */
export const feedbackWords = {
  read: "Read",
  markRead: "Mark read",
  /** Starts with the button's own words, as a screen reader's name must (WCAG 2.5.3; S12.14). */
  markReadLabel: (from: string) => `Mark read: ${from}'s feedback`,
  remove: "Delete",
  removeLabel: (from: string) => `Delete ${from}'s feedback`,
  confirm: (from: string) => `Delete this feedback from ${from}? It can't be undone.`,
  ...confirmDeleteWords,
};

/** The Availability tab (#1209, spec/06 Availability; the approved auto-team picture): every player
 *  set by hand over the feed, and the picked one's panel. */
export const availabilityLoadingWords = "Loading who is set by hand…";
export const setByHandTitle = "Set by hand";
export const noneSetByHandWords = "No player is set by hand.";
export const feedSaysWords = "The feed says";
export const availabilityColumns = {
  position: { short: "Pos", long: "Positions" },
  player: { short: "Player", long: "Player" },
  feed: { short: feedSaysWords, long: feedSaysWords },
  set: { short: "Set to", long: "Set to" },
} as const;
export const AVAILABILITY_WORDS: Record<Availability, string> = { out: "Out", doubtful: "Doubtful", available: "Available" };
/** The panel's choice: the feed's, or one set by hand. */
export const FEED_CHOICE = "feed";
export const availabilityChoiceLabel = "Availability";
export const availabilityChoiceWords = (choice: Availability | typeof FEED_CHOICE) => (choice === FEED_CHOICE ? "The feed" : AVAILABILITY_WORDS[choice]);
/** What it changes (spec/06, spec/09): our own availability, the same in every league. */
export const autoTeamReadsWords = "Away mode reads this in every league.";
/** A player's row button: his name and club, as it shows them (WCAG 2.5.3; S12.14), then what it does. */
export const pickPlayerLabel = (name: string, club: string) => `${name} ${club}: open his availability`;

/** Moving a match to another gameweek (#1417; spec/07 S07.9), and his log of moves (spec/15). */
export const moveMatchTitle = "Move a match";
export const moveGameweekLabel = "Gameweek";
export const gameweekMatchesLoadingWords = "Loading the gameweek's matches…";
export const noGameweekMatchesWords = "No matches this gameweek.";
export const noKickoffWords = "No kick-off time";
/** A match he moved in, and where the window rule would put it. */
export const movedFromWords = (unmoved: number | null) => `Moved here from ${gameweekWords(unmoved)}`;
export const moveToLabel = (match: string) => `Move ${match} to gameweek`;
export const moveWords = "Move";
export const clearMoveWords = "Clear move";
export const clearMoveLabel = (match: string) => `Clear the move of ${match}`;
export const moveLogTitle = "Matches moved";
export const moveLogLoadingWords = "Loading the matches moved…";
export const noMovesWords = "No matches moved yet.";
/** Past the newest the log shows, said as the late corrections say it. */
export const moreMovesWords = moreCorrectionsWords;
function gameweekWords(gameweek: number | null) {
  return gameweek === null ? "no gameweek" : `gameweek ${gameweek}`;
}
/** Managers' asks to be commissioner of a league with none (spec/01 S01.3). */
export const commissionerAsksTitle = "Asks to be commissioner";
export const commissionerAsksLoadingWords = "Loading the asks to be commissioner…";
export const noCommissionerAsksWords = "No one is asking to be commissioner.";
export const refuseWords = "Refuse";
export const approveAskLabel = (email: string, league: string) => `Approve ${email} as commissioner of ${league}`;
export const refuseAskLabel = (email: string, league: string) => `Refuse ${email} as commissioner of ${league}`;
/** Past the oldest the panel shows: those decided make room for the rest. */
export const moreAsksWords = "More are waiting. The rest show as you decide these.";

/** One row of his log: a move, or a clear, which sends the match back where the window rule puts it. */
export const moveLogWords = ({ from, to }: { from: number | null; to: number | null }) =>
  to === null ? `Move cleared from ${gameweekWords(from)}` : `From ${gameweekWords(from)} to ${gameweekWords(to)}`;

/** Test mode's panel, on staging only (spec/20 S20.25, S20.26; #3081). */
export const testModeTitle = "Test mode";
export const testDeadlineLabel = "Deadline";
export const setDeadlineWords = "Set deadline";
/** What setting it moves (Craig, 10 Dec 2026, on #3081): the time is the 15-minute deadline's. */
export const setDeadlineHint =
  "This is the default deadline, 15 minutes before the first kick-off. All the gameweek's kick-offs move to fit it. Leagues with a different deadline rule move too. The next football sync can put the real kick-off times back.";
export const deadlineSetWords = (gameweek: number) => `${gameweekTitle(gameweek)}'s deadline is set.`;
/** Moving on to the next deadline (#3082): every league's, as the whole gameweek moves. */
export { nextDeadlineWords } from "../shared/when/words";
export const nextDeadlineHint = "Moves the next gameweek's deadline to now, in every league on this site. Line-ups lock.";
export const nextDeadlineDoneWords = (gameweek: number) => `${gameweekTitle(gameweek)}'s deadline has passed. Line-ups are locked.`;
/** Resetting a league to before its draft (S20.26; #3074): what goes and what stays is Craig's. */
export const resetLeagueTitle = "Reset a league";
/** Test mode's league pickers' label: the reset's and the next waiver run's (#3083). */
export const testLeagueLabel = "League";
export const resetLeagueWords = "Reset to before the draft";
export const resetLeagueHint = "Squads, picks, line-ups and results go. Managers and settings stay, and the draft can run again.";
export const noTestLeaguesWords = "No leagues to reset.";
export const moreTestLeaguesWords = "There are more leagues than these.";
export const leagueResetWords = (league: string) => `${league} is back to before its draft.`;
/** Running one league's waivers as at its next run time (#3083). */
export const nextWaiverRunWords = "Settle bids";
export const nextWaiverRunHint = "Settles this league's bids as if it were their next settle time. If a deadline comes first, its free agents are released too.";
export const nextWaiverRunDoneWords = (at: number | null) =>
  at === null ? "This league has no settle times. Nothing settled." : `Bids settling as at ${whenWords(at)}. Results in a moment.`;

/** The Guide tab (spec/23 S23.13); its own words are in guideTab/words.ts. */
export const guideTabWords = "Guide";
