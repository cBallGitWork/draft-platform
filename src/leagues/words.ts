// What the league screens say, in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/shared/leagueAccess.ts (`refusals`), and reaches the screen as is.

import { DELETION_UNDO_HOURS, FEWEST_TEAMS, LEAGUE_NAME_MAX, LEAGUES_SHOWN, MOST_TEAMS } from "../../convex/leagues/leagueLimits";
import { screenMoment } from "../../convex/shared/moments";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { NoLinkReply } from "../../convex/signIn/signInReplies";
import { failedWords } from "../shared/words";

/** "Your leagues" (spec/12), which says so when there are none (spec/02). */
export const LEAGUES_TITLE = "Your leagues";
/** When there are more leagues than "Your leagues" lists, so some are missing from it. */
export const leaguesCutWords = `Showing ${LEAGUES_SHOWN} of your leagues. The rest aren't listed.`;
/** The admin's "Create a league". */
export const NEW_LEAGUE_TITLE = "Create a league";

const roleWords: Record<LeagueSummary["roles"][number], string> = {
  commissioner: "commissioner",
  "co-commissioner": "co-commissioner",
  manager: "manager",
  "setting-up": "running it until the draft",
};

/** A person's parts in a league, as a phrase: "Commissioner and manager", as the approved picture
 *  words it (docs/design/approved/leagues). */
export function rolesWords(roles: LeagueSummary["roles"]) {
  const parts = roles.map((role) => roleWords[role]);
  const phrase = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

/** The admin's part in a league where he has no other. */
export const adminWords = "Admin";

/** The way back to "Your leagues" from a page about one league. */
export const backToLeaguesWords = "Back to your leagues";

/** "Your leagues" for someone in none. */
export const notInALeagueWords = (email: string) => `You're signed in as ${email}, and you're not in a league yet.`;

/** "Your leagues" as a table: its columns, and what each row says. */
export const leagueColumns = {
  league: { short: "League", long: "League" },
  you: { short: "You", long: "What you are in the league" },
  team: { short: "Your team", long: "The team you run" },
  teams: { short: "Teams", long: "Teams in the league, and the most it can have" },
} as const;
/** A league with no commissioner (spec/01 S01.1), on the join page. */
export const noCommissionerWords = "No commissioner";
export const noTeamCellWords = "None";
/** Between a league's teams and its most, each its own figure: "6 of 8". */
export const teamsOfMostWords = " of ";

/** The tabs of "Create a league" (docs/design/approved/leagues-new), each its panel's title. */
export const NEW_LEAGUE_TABS = ["league", "game", "commissioner"] as const;
export type NewLeagueTab = (typeof NEW_LEAGUE_TABS)[number];
export const newLeagueTabWords: Record<NewLeagueTab, string> = { league: "League", game: "Game", commissioner: "Commissioner" };
export const newLeagueTabsLabel = "New league tabs";

/** The admin's "Create a league" form. */
export const newLeagueLabels = {
  name: "League name",
  maxTeams: "Maximum teams",
  commissionerEmail: "Commissioner's email",
  /** With no commissioner (spec/01 S01.1), the email field names the set-up manager. */
  setUpEmail: "Set-up manager's email",
  gameMode: "Game mode",
  competitions: "Competitions",
  noCommissioner: "The set-up manager runs the league until the draft starts, then the settings lock.",
  create: "Create the league",
} as const;

/** The game modes (spec/22 S22.1), and what each is, under the keys. */
export const GAME_MODES = ["normal", "classic"] as const;
export type GameModeKey = (typeof GAME_MODES)[number];
export const gameModeWords: Record<GameModeKey, string> = { normal: "Normal", classic: "Classic" };
export const gameModeHints: Record<GameModeKey, string> = {
  normal: "Managers set a formation, a role for each player and team instructions.",
  classic: "Managers pick any eleven inside each position's limits. Its own scoring. No formations, roles or team instructions.",
};
export const gameModeFixedWords = "Can't be changed once the league is made.";

/** What Create the league still needs, beside it while it is greyed: the first thing missing. */
export const needsWords = {
  name: "Needs a league name",
  maxTeams: `Needs maximum teams from ${FEWEST_TEAMS} to ${MOST_TEAMS}`,
  commissionerEmail: "Needs a commissioner's email",
  setUpEmail: "Needs a set-up manager's email",
} as const;

/** Why the commissioner's sign-in link didn't go, for each answer but "check your email". */
export const unsentLinkWords: Record<NoLinkReply, string> = {
  tryLater: "too many links were asked for that email in the last hour",
  paused: "today's emails have all been sent",
  notSent: "the email service didn't send it",
};

export const unsentLink = (email: string, reason: string) =>
  `No sign-in link went to ${email}: ${reason}. They can ask for one on the sign-in page.`;

export const maxTeamsHint = `${FEWEST_TEAMS} to ${MOST_TEAMS}. The commissioner can change it later, but never below the teams already in.`;
export const leagueNameHint = `Up to ${LEAGUE_NAME_MAX} characters.`;
/** Under the commissioner's email, true for a commissioner new to the site or not (Craig, 11 Nov 2026, #1498). */
export const createLeagueHint = "New to the site? We email a link.";

/** When creating failed before the server could say why: the connection, or the server itself. */
export const createFailedWords = failedWords("the league wasn't made");

/** When switching league failed before the server could say why. */
export const switchFailedWords = failedWords("your league wasn't switched");

/** When leaving a league failed before the server could say why. */
export const leaveFailedWords = failedWords("you haven't left the league");

// Deleting a league (#75, spec/13, Deleting).

export const deleteLeagueWords = "Delete league";
export const deleteLeagueHint = `Hides it from every manager at once. You can undo it from ${LEAGUES_TITLE} for ${DELETION_UNDO_HOURS} hours, then it's gone for good.`;
export { confirmDeleteWords } from "../shared/controls/words";
export const confirmDelete = (leagueName: string) =>
  `Delete ${leagueName}? It's frozen at once and hidden from everyone but its commissioner and the admin. ` +
  `You can undo it for ${DELETION_UNDO_HOURS} hours. After that it's gone for good, with its teams, Mail and history, and everyone else in it is emailed.`;

/** After the league's name, on its strip under Your leagues: when it goes, in the viewer's own zone
 *  (convex/shared/moments.ts, #442). */
export const beingDeleted = (deletesAt: number) =>
  `is being deleted. It's frozen, and only its commissioner and the admin can see it. It goes for good on ${screenMoment(deletesAt)}.`;
export const undoWords = "Undo";

/** When deleting a league, or undoing it, failed before the server could say why. */
export const deleteFailedWords = failedWords("the league wasn't deleted");
export const undoFailedWords = failedWords("the deletion wasn't undone");
