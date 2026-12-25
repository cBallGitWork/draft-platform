// What the role card says (the approved role card, Role card B1; spec/05 Roles; #848), in one place
// for Craig to change in the pull request.

import { ROLE_BARS_MOST } from "../../../../convex/scoring/scoringSet";
import { listSeparator, noFigureWords, PER_NINETY_HEAD, placeWords, ROLE_POINTS_WORDS, signedWords, STAT_POINTS_WORDS, TOTAL_WORDS } from "../../../shared/words";
import { seasonShortWords } from "../../../shared/when/words";
import { gameweekShort } from "../../header/words";
import { ROLE_FIT_SUBJECT } from "../words";

export { inUseWords, pointsHead } from "../words";
export { figureWords, noFigureWords, signedWords } from "../../../shared/words";
export { cancelWords } from "../../../shared/controls/words";
export { nextFixtureShort, rolePointsExplained, starsExplained } from "../../../shared/match/words";

/** The card's plate: "Caicedo CHE's role", then his slot's chip and its position in words. */
export const cardTitle = (name: string) => `${name}'s role`;
export const closeCardLabel = (name: string) => `Close ${name}'s role card`;

export const ROLES_TITLE = "Roles for this position";
/** His matches the card prices, in a line: "last match", "last 5 matches". */
const lastMatchesWords = (matches: number) => (matches === 1 ? "last match" : `last ${matches} matches`);
/** The left panel's plate aside: his stat points over the matches the card prices. */
export const basePointsHead = (matches: number) => `${STAT_POINTS_WORDS}, ${lastMatchesWords(matches)}`;
/** Two heads the roles table and the matches table both carry. */
const fromRoleHead = ROLE_POINTS_WORDS;
const totalHead = TOTAL_WORDS;
export const ROLE_COLUMNS = { role: "Role", fit: ROLE_FIT_SUBJECT, rewards: "Rewards", punishes: "Punishes", fromRole: fromRoleHead, total: totalHead } as const;
/** A role no real Sportmonks read has shown the stats of yet (spec/05 `S05.30`). */
export const notTestedWords = "Not tested";
/** spec/05 Roles: a role moves a match by at most 3 either way (Craig, 5 Nov 2026). */
export const roleLimitWords = `Max ±${ROLE_BARS_MOST} a match`;
export const rewardsWords = (stats: readonly string[]) => stats.join(listSeparator);

/** What a role's stars mean in a word (the approved role card: "a word beside the stars"; Craig,
 *  9 Nov 2026): 5 Outstanding down to 1 Poor, a half star rounding down. */
const STAR_WORDS = ["Poor", "Poor", "Fair", "Good", "Very good", "Outstanding"] as const;
export const starWords = (stars: number) => STAR_WORDS[Math.floor(stars)];

/** The previewed role's aside: what it would have given against the role in use, over his matches. */
export const againstInUseWords = (difference: number, inUse: string, matches: number) => `${signedWords(difference)} on ${inUse} in his last ${matches === 1 ? "match" : matches}`;

/** His season for the role's stats, per 90 and ranked (S05.87); "of 84" once the ranking has loaded. */
export const seasonHeads = { season: "His season", perNinety: PER_NINETY_HEAD } as const;
export const seasonRankHead = (of: number | undefined) => (of === undefined ? "Rank" : `Rank, of ${of}`);
export const seasonPlaceWords = (place: number | null) => (place === null ? noFigureWords : placeWords(place));
/** To one decimal, so figures line up: "6.9", "2.0". */
export const perNinetyWords = (value: number | null) => (value === null ? noFigureWords : value.toFixed(1));
export const whereHeMovesWords = "Where he moves";

/** His matches under the previewed role. */
export const matchesTitle = (matches: number, role: string) => `His ${lastMatchesWords(matches)} played, as ${role.toLowerCase()}`;
export const noMatchesWords = "No matches yet";
export const MATCH_COLUMNS = { gameweek: "GW", opponent: "Opponent", minutes: "Mins", base: STAT_POINTS_WORDS, fromRole: fromRoleHead, total: totalHead } as const;
export const lastNWords = (matches: number) => `Last ${matches === 1 ? "match" : matches}`;
export { gameweekShort, seasonShortWords };
/** One of last season's matches, whose copy holds no opponent. */
export const lastSeasonWords = "Last season";
export const roleMovedNothingWords = (role: string) => `${role}: nothing either way`;
export const showMatchLabel = (match: string) => `${match}, how the role scored`;

export const playAsWords = (role: string) => `Play him as ${role}`;
export const loadingCardWords = "Loading his roles…";
