import { TEST_LEAGUE_BOTS, TEST_LEAGUE_TEAMS } from "../../../convex/e2e/testLeagueLimits";
import { countInWords } from "../../../convex/shared/numberWords";
import { awayModeWords } from "../../shared/words";
import type { TestLeagueMade } from "./seam";

// Test mode's Test league panel's words (spec/20 S20.27, S20.28).

export const testLeagueTitle = "Test league";
export const seedLeagueWords = "Seed a test league";
export const seedLeagueHint =
  `Makes a ${TEST_LEAGUE_TEAMS}-team league: ${countInWords(TEST_LEAGUE_BOTS)} bots and you, with you as commissioner. Bots draft from the rankings, pick straight away and stay on ${awayModeWords}. They make no trades or bids.`;
export const leagueSeededWords = ({ name }: TestLeagueMade) => `${name} is ready. Start its draft when you like.`;

export const botLabel = "Manager";
export const signInAsWords = "Sign in as him";
export const openAsWords = (managerName: string) => `Open as ${managerName}`;
export const openAsHint = "Opens in a new tab. You stay signed in here. The link works once, for a minute.";
export const noBotsWords = "No test leagues yet. Seed one first.";
