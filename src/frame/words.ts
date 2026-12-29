// What the frame says, in one place for Craig to change in the pull request.

import { PRODUCT_NAME } from "../../convex/shared/product";
import { bidsWord } from "../shared/words";

/** A page whose data couldn't be read (ReadFailed.tsx): its title, the alert strip's words, the
 *  same whatever failed, a refusal too (spec/12), saying what failed like a failed save does
 *  (`failedWords`; Craig, 24 Dec 2026, #3538: "Say what failed"), and the button that reads again
 *  (Craig, 31 Oct 2026, #489). */
export const ERROR_PAGE_TITLE = "This page can't be shown";
export const readFailedWords = "This page couldn't load. Check your connection and try again.";
export const retryWords = "Retry";

/** The browser tab's name for a page: the page first, so a row of tabs tells them apart (UI-184). */
export const tabTitle = (page: string) => `${page} – ${PRODUCT_NAME}`;

/** The top bar: its two menus, named for screen readers, its next-job button, and Sign out. */
export const mainMenuLabel = "Main";
export const sectionTabsLabel = "Section";
/** My team's Transactions tab while claims are pending, for screen readers: "Transactions, 3
 *  pending claims" (#1200). */
export const pendingClaimsTabLabel = (label: string, claims: number) => `${label}, ${claims} ${bidsWord(claims)} waiting`;
export const nothingNeedsYouWords = "Nothing to do";
/** The next-job button says the job ("3 unread", "Set line-up", "Answer offer"; Craig, 18 Nov
 *  2026: FM's "Continue" said nothing), and names where it goes for screen readers. */
export { setLineupLink as setLineupJob } from "../shared/words";
export const answerOfferJob = "Answer offer";
/** While his pick is on the clock in the draft, ahead of every other job (S12.67). */
export const makePickJob = "Make your pick";
export const continueLabel = (job: string, place: string) => `${job}, in ${place}`;
export const signOutWords = "Sign out";

/** The top bar's league switcher (LeagueSwitcher.tsx): the league the app is in, and the way to them all. */
export const currentLeagueLabel = "League:";
export const allLeaguesWords = "All your leagues";

/** Leaving the league the app is in, from the foot of the switcher's list (LeaveLeague.tsx). */
export const leaveWords = {
  open: "Leave this league",
  confirm: (leagueName: string, teamName: string) =>
    `Leave ${leagueName}? You stop running ${teamName} straight away. The team stays in the league for the commissioner to give to someone else.`,
  yes: "Leave",
  no: "Stay",
} as const;

/** The Commissioner section's item and tabs in the top menu (S12.18), as its approved picture
 *  names them. */
export const commissionerMenuWords = {
  commissioner: "Commissioner",
  gameweeks: "Gameweeks",
  invites: "Invites",
  squads: "Squads",
  settings: "Settings",
} as const;
