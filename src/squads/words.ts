// What the squads screen says, in one place for Craig to change in the pull request. Why the
// server refused a change is in convex/squads/squads.ts (`squadRefusals`), and reaches the screen as is.

import { failedWords, menuWords, SEASON_POINTS_WORDS, seasonPointsHead } from "../shared/words";
import { gameweekShort } from "../shared/when/words";
import { hoursWords } from "../../convex/shared/time";
import { WAIVER_MS } from "../../convex/waivers/waiverLimits";

export { foundListLabel, freeAgentWords, waiversWords as releasedWords, noManagerWords, noneFoundWords, ofMostWords, playerCardWords, playersCount, searchingWords, squadTableLabel } from "../shared/words";

export const SQUADS_TITLE = "Squads";
export const loadingWords = "Loading the squads…";
export { loadingSquadWords as loadingTeamWords } from "../shared/words";
export const onTeamWords = (teamName: string) => `On ${teamName}`;
export const emptySquadWords = "No players yet.";
export const noTeamsWords = "No teams yet.";
/** A player on the league's only team. */
export const noOtherTeamWords = "No other team to move him to.";
export { leftLeagueWords as goneWords } from "../shared/words";

/** The league's teams: one opens its squad beside them. */
export const TEAMS_TITLE = "Teams";
const managerWord = "Manager";
export const teamColumns = {
  team: { short: "Team", long: "Team" },
  manager: { short: managerWord, long: managerWord },
  squad: { short: menuWords.squad, long: "Players in the squad" },
} as const;

/** The picked team's squad. */
export const playerColumns = {
  positions: { short: "Pos", long: "Positions, main first" }, // one-home-ok: the words of this kept elsewhere are another feature's, which featureImports keeps out
  player: { short: "Player", long: "Player" },
  next: { short: "Next", long: "Next match" }, // one-home-ok: the words of this kept elsewhere are another feature's, which featureImports keeps out
  points: seasonPointsHead,
} as const;

/** Adding a free agent to the picked team. */
export const addPlayerWords = {
  title: "Add a player",
  box: "Search a player",
  add: (teamName: string) => `Add to ${teamName}`,
} as const;

/** The picked player's facts, and moving or releasing him. */
export const playerFactLabels = { club: "Club", position: "Position", points: SEASON_POINTS_WORDS } as const;
export const moveToLabel = "Move to"; // one-home-ok: the words of this kept elsewhere are another feature's, which featureImports keeps out
export const moveWords = "Move";
export const releaseWords = {
  button: "Release",
  /** Beside the button: a released player goes on waivers, as a manager's drop does (S15.21). */
  then: `then open to bids for ${hoursWords(WAIVER_MS)}`,
  confirm: (name: string, teamName: string) => `Release ${name} from ${teamName}?`,
  yes: "Release him",
  no: "Keep him", // one-home-ok: the words of this kept elsewhere are another feature's, which featureImports keeps out
} as const;

/** The line over the squad saying what the commissioner just did, until he picks again or makes
 *  another change. */
export const doneWords = {
  added: (name: string, teamName: string) => `${name} added to ${teamName}.`,
  moved: (name: string, from: string, to: string) => `${name} moved from ${from} to ${to}.`,
  released: (name: string, teamName: string) => `${name} released from ${teamName}.`,
} as const;

/** The picked team's manager: who, Away mode, and removing them (spec/13, Leaving) or finding one. */
export const MANAGER_TITLE = managerWord;
export const emailLabel = "Email";
export const removeWords = {
  button: (name: string) => `Remove ${name}`,
  confirm: (name: string, teamName: string) =>
    `Remove ${name} from ${teamName}? They leave the league at once. ${teamName} keeps its name, and you can hand it on with an invite or a request.`,
  yes: "Remove them",
  no: "Keep them",
} as const;
export const inviteManagerWords = "Invite a manager";

/** Each team's auto team (spec/09; the approved auto-team picture): the switch, Off or On. A team
 *  with no manager is on until handed on; a manager's own switch says so, and until when. */
export { awayModeWords as autoTeamLabel } from "../shared/words";
export const AUTO_TEAM_STATES = ["off", "on"] as const;
export const autoTeamStateWords: Record<(typeof AUTO_TEAM_STATES)[number], string> = { off: "Off", on: "On" };
export const untilHandedOnWords = "Until a new manager takes over";
export const managersSwitchWords = (endsAfter: number | null) => (endsAfter === null ? "Set by its manager" : `Set by its manager until ${gameweekShort(endsAfter)}`);

/** Each squad limit the league's rules set that this squad breaks: they warn, never block (spec/15). */
export { warningWords } from "../shared/words";

/** The shared `changeFailedWords` (src/shared/words.ts), naming the squads as what didn't change. */
export const squadChangeFailedWords = failedWords("the squads didn't change");
