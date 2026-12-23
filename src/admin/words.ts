// What the admin's dashboard says, in one place for Craig to change in the pull request. Why the
// server refused a change reaches the screen as is.

import type { ChangeThresholds } from "../../convex/positions/positionChanges";
import { shownPosition, shownPositions } from "../../convex/positions/positionTables";
import { STARTS_FOR_A_POSITION, type ApproveMode, type PositionSource } from "../../convex/positions/positions";
import type { Availability } from "../../convex/shared/playerAvailability";
import type { FeedState } from "../../convex/admin/feedState";
import { feedNameOf } from "../../convex/shared/feedSchedule";
import { FEEDBACK_TITLE } from "../feedback/words";
import { capitalised, LOCALE } from "../../convex/shared/moments";
import { countInWords } from "../../convex/shared/numberWords";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../convex/shared/time";
import { confirmDeleteWords } from "../shared/controls/words";
import { versusWords } from "../shared/match/words";
import { AVAILABILITY_WORDS } from "../shared/words";
import { whenWords } from "../shared/when/words";
import { READING_SITES, siteSearchUrl } from "./paths";
export { searchingWords } from "../shared/words";

export const ADMIN_TITLE = "Admin dashboard";
export const loadingWords = "Loading…";
export const saveWords = "Save";

/** The dashboard's tabs, in their order on its title plate. */
export const adminTabsLabel = "Admin";
export const positionsTabWords = "Positions";
export const scoringTabWords = "Scoring";
export const feedsTabWords = "Feeds";
export const feedbackTabWords = FEEDBACK_TITLE;
export const availabilityTabWords = "Availability";
export const clubsTabWords = "Clubs";
export const matchesTabWords = "Matches";
export const settingsTabWords = "Settings";
/** Staging's alone (spec/20 S20.25). */
export const testTabWords = "Test";
export const guideTabWords = "Guide";
/** A tab with something for him, its shown words first (WCAG 2.5.3; S12.14). */
export const tabWaitingLabel = (tab: string, count: number) => `${tab} ${count} waiting`;

export const newSigningsTitle = "New signings";
export const newSigningsHint = "No starts yet, so they play where their club squad lists them.";
export const noNewSigningsWords = "No new signings.";
export const labelWords = (label: string) => `Label: ${label}`;
export const confirmWords = "Confirm";
export const confirmLabel = (name: string) => `Confirm ${name}'s label`;

export const waitingTitle = "Waiting for approval";
const STARTS_EACH = `${capitalised(countInWords(STARTS_FOR_A_POSITION))} starts there each.`;
export const waitingHints: Record<ApproveMode, string> = {
  proposals: `${STARTS_EACH} Not used until you approve.`,
  countAtOnce: `${STARTS_EACH} Already in use.`,
};
export const noWaitingWords = "Nothing to approve.";
export const proposalsWords = (positions: readonly string[]) => `Starts: ${shownPositions(positions)}`;
export const approveWords = "Approve";
export const approveLabel = (name: string) => `Approve ${name}'s starts`;

/** What flags a position, then removes it (spec/06, When positions change). */
const IN_A_ROW_ELSEWHERE = "starts in a row elsewhere";

export const changesTitle = "Position changes";
export const changesHint = ({ flagAfter, removeAfter }: ChangeThresholds) =>
  `Flagged after ${flagAfter} ${IN_A_ROW_ELSEWHERE}, removed after ${removeAfter}. To keep one, set it by hand.`;
export const noChangesWords = "Nothing flagged or removed.";
export const flaggedTitle = "Flagged";
export const flaggedWords = (position: string, startsElsewhere: number) => `${shownPosition(position)}: ${startsElsewhere} ${IN_A_ROW_ELSEWHERE}`;
export const removedTitle = "Removed";
export const removedWords = (position: string) => `${shownPosition(position)} removed`;

export const clubTitle = "Approve a whole club";
export const clubLabel = "Club";
export const approveClubWords = "Approve the club";

export const findHint = "What you set or remove stays that way, whatever his starts say. Removing a position sends a letter to managers using him there.";
export const noPositionsWords = "No positions yet.";
/** A player with no positions counts towards one area's squad minimum, the admin's choice, until a
 *  feed places him (spec/06 `S06.1`). */
export const unplacedAreaLabel = (name: string) => `Count ${name} in squad minimums as`;
export const noAreaWords = "None";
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
export { AVAILABILITY_WORDS };
/** The panel's choice: the feed's, or one set by hand. */
export const FEED_CHOICE = "feed";
export const availabilityChoiceLabel = "Availability";
export const availabilityChoiceWords = (choice: Availability | typeof FEED_CHOICE) => (choice === FEED_CHOICE ? "The feed" : AVAILABILITY_WORDS[choice]);
/** What it changes (spec/06, spec/09): our own availability, the same in every league. */
export const autoTeamReadsWords = "Away mode reads this in every league.";
/** A player's row button: his name and club, as it shows them (WCAG 2.5.3; S12.14), then what it does. */
export const pickPlayerLabel = (name: string, club: string) => `${name} ${club}: open his availability`;

/** Managers' asks to be commissioner of a league with none (spec/01 S01.3). */
export const commissionerAsksTitle = "Commissioner requests";
export const commissionerAsksLoadingWords = "Loading…";
export const noCommissionerAsksWords = "No requests.";
export const refuseWords = "Refuse";
export const approveAskLabel = (email: string, league: string) => `Approve ${email} as commissioner of ${league}`;
export const refuseAskLabel = (email: string, league: string) => `Refuse ${email} as commissioner of ${league}`;
/** Past the oldest the panel shows: those decided make room for the rest. */
export const moreAsksWords = "More waiting.";
