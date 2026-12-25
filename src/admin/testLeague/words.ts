import { TEST_LEAGUE_BOTS } from "../../../convex/e2e/testLeagueLimits";
import { countInWords } from "../../../convex/shared/numberWords";
import type { TestLeagueMade } from "./seam";

// The Test tab's words for test leagues and their bots (spec/20 S20.27, S20.28).

export const seedLeagueWords = "Make a test league";
export const seedLeagueHint = `You as commissioner, plus ${countInWords(TEST_LEAGUE_BOTS)} bots.`;
export const leagueSeededWords = ({ name }: TestLeagueMade) => `${name} is ready to draft.`;

export const signInAsTitle = "Sign in as";
export const botColumns = {
  manager: { short: signInAsTitle, long: signInAsTitle },
  team: { short: "Team", long: "Team" },
  link: { short: "Link", long: "Sign-in link" },
} as const;
/** A bot's name as the button that asks for his link: what screen readers hear. */
export const signInAsLabel = (managerName: string) => `${managerName}: get his sign-in link`;
export const openAsWords = (managerName: string) => `Open as ${managerName}`;
export const openAsHint = "Press a name for his link. It works once, for a minute.";
