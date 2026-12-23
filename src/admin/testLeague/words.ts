import { TEST_LEAGUE_BOTS } from "../../../convex/e2e/testLeagueLimits";
import { countInWords } from "../../../convex/shared/numberWords";
import { awayModeWords } from "../../shared/words";
import type { TestLeagueMade } from "./seam";

// Test mode's Test league panel's words (spec/20 S20.27, S20.28).

export const testLeagueTitle = "Test league";
export const seedLeagueWords = "Make a test league";
export const seedLeagueHint =
  `You as commissioner, plus ${countInWords(TEST_LEAGUE_BOTS)} bots. They draft for themselves, stay on ${awayModeWords} and make no trades or bids.`;
export const leagueSeededWords = ({ name }: TestLeagueMade) => `${name} is ready to draft.`;

export const botLabel = "Manager";
export const signInAsWords = "Get sign-in link";
export const openAsWords = (managerName: string) => `Open as ${managerName}`;
export const openAsHint = "Opens in a new tab. The link works once, for a minute.";
export const noBotsWords = "No test leagues yet.";
