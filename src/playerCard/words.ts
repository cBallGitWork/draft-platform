// What the player card says, in one place for Craig to change in the pull request.

import { assistWords } from "../../convex/football/matches/commentary";
import type { WaiverOrderType } from "../../convex/rules/leagueRulesShape";
import { shownPosition } from "../../convex/positions/positionTables";
import type { FirstRun } from "../myTeam/claims/words";
import type { BookingLine } from "../../convex/shared/bookings";
import { bottomBidsFirstWords, figureWords, notHeldLabel, notHeldShown, placeWords, SEASON_POINTS_WORDS, statNames, thousandsWords, underSiteScoringWords } from "../shared/words";
import { versusWords } from "../shared/match/words";
import { afterLastMatchWords, gameweekColumn, gameweekShort, gameweekWords, whenWords } from "../shared/when/words";

export { figureWords, flagWords, noFigureWords } from "../shared/words";
export { backWords } from "../shared/controls/words";

export const loadingWords = "Loading the player…";
export const noSuchPlayerWords = "Player not found. The link may be wrong.";
export { noLongerInLeagueWords as goneWords } from "../shared/words";

/** The card's head (the approved picture): his name, his positions, club and owner, his figures
 *  beside them, and his actions. */
export const PLAYER_TITLE = "Player";
export { noPositionWords } from "../shared/words";
export const ownedByWords = "Owned by";
/** A released player, on waivers, and when the bids on him settle, the run that can first take him;
 *  that they have `closed`, once they have and until they settle (S08.39); just "Released" with no
 *  run times (Craig, 18 Nov 2026, #2650). */
export function releasedWords(firstRun: FirstRun, closed: boolean): string {
  if (firstRun === null) return "Released";
  return closed ? `Released: bids closed ${whenWords(firstRun.at)}` : `Released: bids settle ${settleWords(firstRun)}`;
}
/** When the run that can first take him settles bids: "Wed 6pm", or "after GW12's last match". */
const settleWords = (run: NonNullable<FirstRun>) => (run.skippedIf !== null ? afterLastMatchWords(run.skippedIf) : whenWords(run.at));
/** On his shirt in the head, so it is plain the number is his club's, never his owner's squad
 *  number (Craig, 12 Nov 2026, on #1496). */
export const clubNumberLabel = (number: number) => `Club number ${figureWords(number)}`;
/** His bookings this season against the next limit still to come (spec/05 S05.60): "4 bookings,
 *  ban at 5 before GW19", "14 bookings, ban at 15" for one that runs all season, and the club's
 *  match while that match has no gameweek. */
export function bookingsWords({ bookings, banAt, byClubMatch, gameweek }: BookingLine): string {
  const count = `${bookings} ${bookings === 1 ? "booking" : "bookings"}, ban at ${banAt}`;
  if (byClubMatch === null) return count;
  return gameweek === null ? `${count} by his club's ${placeWords(byClubMatch)} match` : `${count} before ${gameweekShort(gameweek)}`;
}
/** His figures beside his name, at the position the switch is on (spec/12 S12.1; #1027). */
export const figureLabels = { seasonPoints: SEASON_POINTS_WORDS, aMatch: "Pts per game", minutes: "Minutes", lastFive: "Form" } as const;
/** His rank among every player holding the position the switch is on (Craig, 9 Nov 2026, on
 *  #1027): "Rank at AM", "4th of 38". */
export const rankLabel = (position: string | null) => (position === null ? "Rank" : `Rank at ${shownPosition(position)}`);
export const rankOfWords = (of: number) => `of ${figureWords(of)}`;
export { placeWords };
/** The placeholders the card keeps in their places until their data comes (the README's table). */
/** Opens Trades' New offer with his owner chosen and him asked for (Craig, 9 Nov 2026, on #1027). */
export const offerTradeWords = "Offer a trade";

/** The left column: whether he can play, his news notes, and Suits, his stars in his role. */
export const NEWS_TITLE = "News";
export const noNewsWords = "No news on him.";
/** Each placeholder's name, and what it writes inside it: its heading and the empty-figure mark
 *  (Craig, 13 Nov 2026, on #1976; 18 Nov 2026). */
const NEWS_NOTES_HEAD = "News notes";
export const newsNotesLabel = notHeldLabel(NEWS_NOTES_HEAD);
export const newsNotesShown = notHeldShown(NEWS_NOTES_HEAD);
export const ROLE_FIT_TITLE = "Suits";
/** Under the game log: the club captain hint (spec/17 `S17.7`, after the mini beta). Set-piece
 *  hints are dropped (`S05.24`). */
export const CAPTAIN_TITLE = "Captain";
export const captainLabel = "Club captain";
export const hintNotHeldLabel = notHeldLabel;
export const hintNotHeldShown = notHeldShown;

/** This season's matches, as a game log. */
export { THIS_SEASON as SEASON_TITLE } from "../shared/when/words";
export const noMatchesWords = "He hasn't played a match this season.";
/** The switch over the matches: which of his positions they are priced at. */
export const pricedAtLabel = "Points at";
/** The game log's switch: the categories that score at his position, or every stat we hold. */
export const logViewLabel = "Columns";
export const logViews = { scoring: "Scoring", all: "All stats" } as const;
/** Beside points that may still move ("Live", as on My team's fixtures): the match isn't final, or
 *  his team's auto-subs aren't (spec/12). */
export { liveWords, provisionalWords } from "../shared/match/words";
export const columns = {
  gameweek: gameweekColumn,
  opponent: { short: "Opp", long: "Opponent" },
  score: { short: "Score", long: "Score" },
  minutes: { short: "Min", long: statNames.minutes },
  points: { short: "Pts", long: `Points ${underSiteScoringWords}` },
} as const;
export { notArrivedWords } from "../shared/match/words";
/** A match his club's postponement took out, kept as its row, naming the side he'd have met:
 *  "Postponed: Newcastle". No reason, as no feed gives one (Craig, 12 Nov 2026, on #1496). */
export const postponedWords = "Postponed";
export const postponedRowWords = (opponent: string | null) => (opponent === null ? postponedWords : `${postponedWords}: ${opponent}`);
/** Before a match's points, the league's override, its reason on hover. */
export const overriddenWasWords = (was: number | null) => (was === null ? "Overridden" : `Overridden, was ${figureWords(was)}`);
/** The selected match's breakdown, at the top of the right column: "GW8, LIV (A) 2–1". */
export const matchTitle = (gameweek: number | null, opponent: string, score: string | null) =>
  `${gameweek === null ? "" : `${gameweekShort(gameweek)}, `}${opponent}${score === null ? "" : ` ${score}`}`;
/** His goals in a match the site ruled the assist of (spec/24 S24.18): "Goal 13': assist under review". */
export const RULED_GOALS_LABEL = "Assists for his goals";
export const ruledGoalWords = (minute: string, assist: Parameters<typeof assistWords>[0]) => `Goal ${minute}: ${assistWords(assist)}`;
/** The lines in a match's breakdown: each category he earned or lost points in, as "Goals 5",
 *  and why. */
export const breakdownLabel = (gameweek: number | null) => (gameweek === null ? "Points by category" : `${gameweekWords(gameweek)} points by category`);

/** Last season's one line under the game log (spec/12; Craig, 6 Nov 2026), as the approved picture
 *  has it: "2025/26: 36 matches, 3,012 min," then his points, picked out, then "pts". */
export const LAST_SEASON_TITLE = "Last season, under today's scoring";
export const lastSeasonWords = (season: number, { appearances, minutes }: { appearances: number; minutes: number }) =>
  `${season}/${String((season + 1) % 100).padStart(2, "0")}: ${thousandsWords(appearances)} ${appearances === 1 ? "match" : "matches"}, ${thousandsWords(minutes)} min,`;
export const pointsShortWords = "pts";
export const notInLastSeasonWords = "Not in the Premier League last season.";
export const lastSeasonNotHeldWords = "No stats from last season yet.";

/** His club's next fixtures, in a single row (Craig, 7 Nov 2026). */
export const nextFixturesTitle = (club: string) => `${club}'s next fixtures`;
export { difficultyNotRatedWords } from "../shared/match/words";
export const noFixturesWords = "No dated fixtures ahead.";

/** A commissioner's override of his points in a match (#32, spec/14). */
export { cancelWords as cancelOverrideWords } from "../shared/controls/words";
export { overriddenDoneWords, overriddenWords, overrideFailedWords, overrideHint, overrideLabels, overrideWords, removeOverrideFailedWords, removeOverrideWords } from "../shared/match/words";
export const OVERRIDE_TITLE = "Override points";
export const overrideMatchWords = (gameweek: number | null, home: string, away: string) =>
  `${gameweek === null ? "" : `${gameweekWords(gameweek)}: `}${home} ${versusWords} ${away}`;
/** Taking the override off the match picked (#903, spec/14 S14.5). */
export const overrideRemovedWords = "Override removed. His scored points are back and the league got a letter.";

/** The card's waiver action (#1200, spec/08): on screen a claim is a bid, waivers are released and
 *  a free agent pickup is a signing (SPEC.md Glossary, Craig, 18 Nov 2026). */
export const dropWords = "Drop";
export const confirmDropWords = (name: string) => `Drop ${name}?`;
export const keepWords = "Keep him";
export const claimWords = "Bid";
export const pickUpWords = "Sign";
/** Where Sign or Bid would be, for a player nobody drafted who is still to go on waivers (S08.38). */
export { undraftedHeldWords } from "../../convex/waivers/undraftedWords";
/** There too, once bids on him have closed and until they settle (S08.39). */
export { bidsClosedWords } from "../../convex/waivers/bidsClosedWords";
/** With a bid or a signing, who he names to go (spec/08). */
export const whoGoesLabel = "Drop";
export { chooseDropWords, dropNobodyWords } from "../shared/words";
/** Beside the bid, when bids on him settle, at the first run that can take him, and who bids first
 *  under the league's bid order; a team whose win holds it at the back under reverse table order is
 *  told so (Craig, 18 and 19 Nov 2026, on #2648). With no run times, only who bids first. */
export const bidOrderWords = (firstRun: FirstRun, order: WaiverOrderType, wonBid: boolean) =>
  [
    firstRun === null ? null : `Bids settle ${settleWords(firstRun)}.`,
    order === "rotating" ? "Bid order rotates: the last team to win a bid goes to the back." : bottomBidsFirstWords,
    order === "reverseStandings" && wonBid ? "A team that wins a bid goes to the back until the gameweek ends." : null,
  ]
    .filter((line) => line !== null)
    .join(" ");
/** While he has a bid in, or more than one, with Withdraw beside it (S08.32, #2648). */
export const bidInWords = (firstRun: FirstRun, bids = 1) => {
  const hear = firstRun === null ? "" : ` ${firstRun.skippedIf !== null ? settleWords(firstRun) : `after ${settleWords(firstRun)}`},`;
  return `${bids === 1 ? "Bid" : `${bids} bids`} in. You'll hear${hear} in Mail.`;
};
/** Withdraw, where he has more than one bid in on him: each by who it drops. */
export const withdrawOneWords = (dropName: string | null) => (dropName === null ? "Withdraw, no drop" : `Withdraw, drop ${dropName}`);
export { withdrawWords } from "../shared/controls/words";
export const waiverFailedWords = "That couldn't be done. Try again.";

/** The role line, after his stats' lines, and its name for screen readers (Craig, 18 Nov 2026). */
export { roleLineLabel } from "../shared/words";
/** Under the role line, what role points are, always shown (Craig, 19 Nov 2026, on #2655). */
export { rolePointsExplained } from "../shared/match/words";
