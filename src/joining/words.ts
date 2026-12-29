// What joining's screens say (#73), in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/joining/joining.ts and convex/shared/leagueAccess.ts, and reaches the
// screen as is.

import type { EndedInvite } from "../../convex/joining/endedInvite";
import type { Delivery } from "../../convex/joining/joining";
import { INVITE_DAYS, ROWS_SHOWN } from "../../convex/joining/joiningShared";
import { unsentLinkWords } from "../leagues/words";
import { capitalised } from "../../convex/shared/moments";
import { joinRequestsWords, noManagerWords, ofMostWords } from "../shared/words";

/** The commissioner's page: its title, and the link to it from their leagues. */
export const INVITES_TITLE = "Invites and join requests";

/** The team an invite or an approval is for, when it isn't one with no manager. */
export const newTeamWords = "New team";
/** One with no manager, among the teams to pick from. */
export const freeTeamWords = (teamName: string) => `${teamName}, no manager`;
/** In the team box once the team it held has gone. */
export const pickATeamWords = "Pick a team";
export const noTeamWords = "The league is full, and no team is free for a new manager.";

/** Why an invite waits for tomorrow (spec/13). */
const dayIsSpent = "Today's emails have all gone.";

/** How an invite stands: `short` in its row, and `more` in its panel, or null when the row says it all. */
type StandingWords = { short: string; more: string | null };
const notSent = "Not sent";
/** Where a live invite's email stands. */
export const deliveryWords: Record<Delivery, StandingWords> = {
  sending: { short: "Sending…", more: null },
  sent: { short: "Waiting", more: null },
  waiting: { short: "Sends tomorrow", more: dayIsSpent },
  tryLater: { short: notSent, more: `${capitalised(unsentLinkWords.tryLater)}. Resend it later.` },
  notSent: { short: notSent, more: `${capitalised(unsentLinkWords.notSent)}. Resend it.` },
};
export const expiredWords: StandingWords = { short: "Expired", more: `Resend it for ${INVITE_DAYS} more days.` };
export const joinedWords = (teamName: string): StandingWords => ({ short: "Joined", more: `Now running ${teamName}.` });
/** A reason as its own sentence after another, or nothing when none was kept. */
const thenReason = (reason: string | null) => (reason === null ? "" : ` ${reason}`);

export const couldNotJoinWords = (reason: string | null): StandingWords => ({ short: "Couldn't join", more: `Signed in, but couldn't join.${thenReason(reason)}` });
/** An invite held for tomorrow that no longer worked by then, so its email never went (#4351). */
export const heldBackWords = (reason: string): StandingWords => ({ short: notSent, more: `Waited a day, then couldn't be sent. ${reason}` });

/** "Your leagues" for someone in none, when their newest invite is live but a sign-in's fault kept
 *  them from joining (Craig, 12 Nov 2026, on #1437). */
export const joinFailedWords = "Couldn't add you to the league. Open your invite link again.";

/** "Your leagues" for someone in none, when their newest invite ended without them joining, or a
 *  fault kept them from joining by it. */
export function endedInviteWords({ leagueName, ended, reason }: EndedInvite): string {
  if (ended === "joinFailed") return joinFailedWords;
  const how = { expired: "expired.", cancelled: "was cancelled.", couldNotJoin: `couldn't be used.${thenReason(reason)}` }[ended];
  return `Your invite to ${leagueName} ${how} Ask the commissioner for a new one.`;
}

/** The strip telling the commissioner that invites wait for tomorrow (spec/13). */
export const waitingStrip = (waiting: number) =>
  `${dayIsSpent} ${waiting === 1 ? "1 invite goes" : `${waiting} invites go`} out tomorrow.`;

/** The strips saying the page lists only the newest ROWS_SHOWN of each (#410). */
export const invitesCutWords = `Showing the newest ${ROWS_SHOWN} live invites. Older ones aren't listed.`;
export const requestsCutWords = `Showing the newest ${ROWS_SHOWN} join requests. Older ones aren't listed.`;

export const loadingWords = "Loading…";
export const notYoursWords = "You don't run this league, or it doesn't exist.";

/** A person's address, wherever the page has one. */
export const emailWord = "Email";

/** The emailed invites, the form that sends another, and the picked one's controls. */
export const emailInvitesWords = {
  title: "Emailed invites",
  box: "name@example.com",
  send: "Send invite",
  resend: "Resend",
  cancel: "Cancel",
} as const;
export const inviteColumns = {
  email: { short: emailWord, long: emailWord },
  team: { short: "For", long: "Team" },
  sent: { short: "Sent", long: "Sent" },
  expires: { short: "Expires", long: "Expires" },
  standing: { short: "Status", long: "Status" },
} as const;
export const noInvitesWords = "No invites yet.";

/** The league's one invite link. */
export const inviteLinkWords = {
  title: "Invite link",
  label: "The league's invite link",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Couldn't copy it. Select the link and copy it yourself.",
  replace: "Replace link",
  on: "Link on",
} as const;

/** The join requests the link made, each approved to a team or refused. */
export const requestsWords = {
  title: joinRequestsWords,
  team: "Team",
  approve: "Approve",
  refuse: "Refuse",
} as const;
export const requestColumns = {
  name: { short: "Name", long: "Name" },
  email: { short: emailWord, long: emailWord },
  asked: { short: "Asked", long: "Asked" },
} as const;
export const noRequestsWords = "No one is waiting.";

/** The league's teams, and the ones with no manager. */
export const teamsWords = { title: "Teams", noManager: noManagerWords, ofMost: ofMostWords } as const;

/** The sign-in page, opened from an invite link while signed out. */
export const signInToJoinWords = "Sign in to ask to join.";

export const joinPageWords = {
  title: "Join a league",
  loading: loadingWords,
  commissioner: "Commissioner",
  teams: "Teams",
  /** Follows the "3 of 8" figures, as Your leagues sets them. */
  teamsAfter: " teams",
  ask: "Ask to join",
  /** The side panel saying how joining goes, as the approved picture words it. */
  joiningTitle: "Joining",
  joining: "The commissioner approves each request. You get an email once you are in.",
  waiting: (leagueName: string) =>
    `Your request to join ${leagueName} is waiting for the commissioner. You'll get an email once it's approved.`,
  inLeague: (leagueName: string, teamName: string) => `You're in ${leagueName}, running ${teamName}.`,
} as const;

/** Your leagues' side panels, as its approved pictures word them (docs/design/approved/leagues). */
export const yourJoinRequestWords = {
  title: "Your join request",
  waiting: "Waiting for its commissioner. You get an email once you are approved.",
} as const;
export const joiningALeagueWords = {
  title: "Joining a league",
  how: "You join from a commissioner's emailed invite, or their league's invite link.",
} as const;
