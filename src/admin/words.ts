// What the admin's dashboard says, in one place for Craig to change in the pull request. Why the
// server refused a change reaches the screen as is.

import type { Availability, SidelineKind } from "../../convex/shared/playerAvailability";
import { FEEDBACK_TITLE } from "../feedback/words";
import { confirmDeleteWords, shortThenLongName } from "../shared/controls/words";
import { AVAILABILITY_WORDS } from "../shared/words";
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
export const dubiousGoalsTabWords = "Dubious goals";
export const settingsTabWords = "Settings";
/** Staging's alone (spec/20 S20.25). */
export const testTabWords = "Test";
export const guideTabWords = "Guide";
/** A tab with something for him, its shown words first (WCAG 2.5.3; S12.14). */
export const tabWaitingLabel = (tab: string, count: number) => `${tab} ${count} waiting`;

/** The Feedback tab (#357): what managers sent from the top bar. */
export const feedbackListTitle = "Feedback from managers";
export const feedbackLoadingWords = "Loading the feedback…";
export const noFeedbackWords = "No feedback yet.";
/** Past the newest a list shows. */
export const newestShownWords = (shown: number) => `Showing the newest ${shown}.`;
export const moreFeedbackWords = newestShownWords;
/** A message's own controls (#395, S15.7): mark it read, or delete it after a yes. */
export const feedbackWords = {
  read: "Read",
  markRead: "Mark read",
  /** Starts with the button's own words, as a screen reader's name must (WCAG 2.5.3; S12.14). */
  markReadLabel: (from: string) => `Mark read: ${from}'s feedback`,
  remove: "Delete",
  removeLabel: (from: string) => `Delete ${from}'s feedback`,
  confirm: (from: string) => `Delete ${from}'s feedback? It can't be undone.`,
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
/** The panel's choice: the feed's, or one set by hand, out as injured or suspended (S06.16). */
export const FEED_CHOICE = "feed";
export type AvailabilityChoice = typeof FEED_CHOICE | SidelineKind | Exclude<Availability, "out">;
export const availabilityChoiceLabel = "Availability";
const CHOICE_WORDS: Record<AvailabilityChoice, string> = {
  [FEED_CHOICE]: "The feed",
  injury: "Injured",
  suspension: "Suspended",
  doubtful: AVAILABILITY_WORDS.doubtful,
  available: AVAILABILITY_WORDS.available,
};
export const availabilityChoiceWords = (choice: AvailabilityChoice) => CHOICE_WORDS[choice];
/** What the feed says of him, or the admin set him to: Injured or Suspended for out. */
export const availabilityToldWords = (availability: Availability, kind: SidelineKind | null) => (kind === null ? AVAILABILITY_WORDS[availability] : CHOICE_WORDS[kind]);
/** What it changes (spec/06, spec/09): our own availability, the same in every league. */
export const autoTeamReadsWords = "Away mode uses this in every league.";
/** A player's row button: his name and club, as it shows them (WCAG 2.5.3; S12.14), then what it does. */
export const pickPlayerLabel = ({ name, clubName, clubShortName }: { name: string; clubName: string; clubShortName: string }) =>
  `${name} ${shortThenLongName({ short: clubShortName, long: clubName })}: open his availability`;

/** Past the oldest a list shows: those decided make room for the rest. */
export const moreAsksWords = "More waiting.";