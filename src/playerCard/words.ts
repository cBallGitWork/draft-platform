// What the player card says, in one place for Craig to change in the pull request.

import type { CategoryWhy, Cut, PricedBy, SlotValue } from "../../convex/scoring/scoring";
import type { WaiverOrderType } from "../../convex/rules/leagueRulesShape";
import { shownPosition } from "../../convex/positions/positionTables";
import type { FirstRun } from "../myTeam/claims/words";
import { AREA_PLAYER_WORDS, bottomBidsFirstWords, figureWords, notHeldLabel, notHeldShown, SEASON_POINTS_WORDS, signedWords, statNames, thousandsWords, underSiteScoringWords } from "../shared/words";
import { versusWords } from "../shared/match/words";
import { afterLastMatchWords, gameweekColumn, gameweekShort, gameweekWords, whenWords } from "../shared/when/words";

export { figureWords, noFigureWords } from "../shared/words";
export { backWords } from "../shared/controls/words";

export const loadingWords = "Loading the player…";
export const noSuchPlayerWords = "Player not found. The link may be wrong.";
export { noLongerInLeagueWords as goneWords } from "../shared/words";

/** The card's head (the approved picture): his name, his positions, club and owner, his figures
 *  beside them, and his actions. */
export const PLAYER_TITLE = "Player";
export const noPositionsWords = "No position yet";
export const ownedByWords = "Owned by";
/** A released player, on waivers, and when the bids on him settle, the run that can first take him;
 *  just "Released" with no run times (Craig, 18 Nov 2026, #2650). */
export const releasedWords = (firstRun: FirstRun) => (firstRun === null ? "Released" : `Released: bids settle ${settleWords(firstRun)}`);
/** When the run that can first take him settles bids: "Wed 6pm", or "after GW12's last match". */
const settleWords = (run: NonNullable<FirstRun>) => (run.skippedIf !== null ? afterLastMatchWords(run.skippedIf) : whenWords(run.at));
/** On his shirt in the head, so it is plain the number is his club's, never his owner's squad
 *  number (Craig, 12 Nov 2026, on #1496). */
export const clubNumberLabel = (number: number) => `Club number ${figureWords(number)}`;
export const chanceWords = (percent: number) => `${percent}% chance of playing next round`;
/** His figures beside his name, at the position the switch is on (spec/12 S12.1; #1027). */
export const figureLabels = { seasonPoints: SEASON_POINTS_WORDS, aMatch: "Pts per game", minutes: "Minutes", lastFive: "Form" } as const;
/** His rank among every player holding the position the switch is on (Craig, 9 Nov 2026, on
 *  #1027): "Rank at AM", "4th of 38". */
export const rankLabel = (position: string | null) => (position === null ? "Rank" : `Rank at ${shownPosition(position)}`);
export const rankOfWords = (of: number) => `of ${figureWords(of)}`;
export { placeWords } from "../shared/words";
/** The placeholders the card keeps in their places until their data comes (the README's table). */
/** Opens Trades' New offer with his owner chosen and him asked for (Craig, 9 Nov 2026, on #1027). */
export const offerTradeWords = "Offer a trade";

/** The left column: FPL's news on him, his news notes, and Suits, his stars in his role. */
export const NEWS_TITLE = "News";
export const noNewsWords = "No news on him.";
/** Each placeholder's name, and what it writes inside it: its heading and the empty-figure mark
 *  (Craig, 13 Nov 2026, on #1976; 18 Nov 2026). */
const NEWS_NOTES_HEAD = "News notes";
export const newsNotesLabel = notHeldLabel(NEWS_NOTES_HEAD);
export const newsNotesShown = notHeldShown(NEWS_NOTES_HEAD);
export const ROLE_FIT_TITLE = "Suits";
export const roleFitLabel = notHeldLabel(ROLE_FIT_TITLE);
export const roleFitShown = notHeldShown(ROLE_FIT_TITLE);
/** Under the game log: the club captain hint (spec/17 `S17.7`, after the mini beta). Set-piece
 *  hints are dropped (`S05.24`). */
export const CAPTAIN_TITLE = "Captain";
export const captainLabel = "Club captain";
export const hintNotHeldLabel = notHeldLabel;
export const hintNotHeldShown = notHeldShown;

/** This season's matches, as a game log. */
export const SEASON_TITLE = "This season";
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
  opponent: { short: "Opp", long: "Opponent, at home (H) or away (A)" },
  score: { short: "Score", long: "The match's score, home side first" },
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
/** The lines in a match's breakdown: each category he earned or lost points in, as "Goals scored
 *  5", and why. */
export const breakdownLabel = (gameweek: number | null) => (gameweek === null ? "Points by category" : `${gameweekWords(gameweek)} points by category`);
export const nothingEarnedWords = "No category earned him points.";
/** Why a category's points are what they are (spec/14, On screen), after its name, with its points
 *  apart at the line's end (the approved picture): "1 at 5 each for Midfield", "4, 1 for every 3",
 *  "14, 2 for 10 or more and 2 for 12 or more, held to at most 2", "1 at 4 each for Defence, but
 *  none under 60 minutes", "2 at 1 each, reaching its limit of at most 2": the last cost him
 *  nothing (#863). */
export const whyWords = ({ actions, value, pricedBy, cut }: CategoryWhy) => `${valueWords(value, actions)}${pricedByWords(pricedBy)}${cutWords(cut)}`;
const valueWords = (value: SlotValue, actions: number) => {
  switch (value.shape) {
    case "perAction":
      return `${figureWords(actions)} at ${figureWords(value.points)} each`;
    case "perCount":
      return `${figureWords(actions)}, ${figureWords(value.points)} for every ${figureWords(value.every)}`;
    case "bands":
      return `${figureWords(actions)}, ${value.earned.length === 0 ? "no band reached" : value.earned.map(({ atLeast, points }) => `${figureWords(points)} for ${figureWords(atLeast)} or more`).join(" and ")}`;
  }
};
const pricedByWords = (pricedBy: PricedBy) => {
  switch (pricedBy.by) {
    case "all":
      return "";
    case "area":
      return ` for ${AREA_PLAYER_WORDS[pricedBy.area]}`;
    case "position":
      return ` for ${shownPosition(pricedBy.position)}`;
    case "formation":
      return ` for a ${pricedBy.formation}`;
    default:
      // A classic league's: "for CM" (spec/22 `S22.19`).
      return ` for ${pricedBy.line}`;
  }
};
const cutWords = (cut: Cut | null) => {
  if (cut === null) return "";
  switch (cut.by) {
    case "minutes":
      return `, but none under ${figureWords(cut.atLeast)} minutes`;
    case "max":
      return `, held to at most ${figureWords(cut.limit)}`;
    case "min":
      return `, held to at least ${figureWords(cut.limit)}`;
    case "atMax":
      return `, reaching its limit of at most ${figureWords(cut.limit)}`;
    case "atMin":
      return `, reaching its limit of at least ${figureWords(cut.limit)}`;
  }
};
/** The breakdown's last line: the version of the site's scoring the match was scored under. */
export const scoredUnderWords = (version: string | null) => `Scored under ${version === null ? "the first scoring set" : `version ${version}`}`;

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
export { difficultyNotRatedWords, statusNotSettledLabel } from "../shared/match/words";
export const noFixturesWords = "No fixtures ahead with a date.";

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
/** With a bid or a signing, who he names to go (spec/08). */
export const whoGoesLabel = "Drop";
export const dropNobodyWords = "Nobody, I have room";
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
/** Once his bid is in, with Withdraw beside it (#2648). */
export const bidInWords = (firstRun: FirstRun) => (firstRun === null ? "Bid in. You'll hear in Mail." : `Bid in. You'll hear ${firstRun.skippedIf !== null ? settleWords(firstRun) : `after ${settleWords(firstRun)}`}, in Mail.`);
export { withdrawWords } from "../shared/controls/words";
export const waiverFailedWords = "That couldn't be done. Try again.";

/** A role's points, signed: "+2", "−1", "0". */
export const adjustmentWords = signedWords;
/** What made his role's points, each side that moved him with its stats (Craig, 5 Nov 2026): "+2:
 *  1 goal in box, 1 shot on target in box; −1: 1 big chance missed". */
export const roleMadeOfWords = (sides: readonly { points: number; lines: readonly { name: string; actions: number }[] }[]) =>
  sides.map(({ points, lines }) => `${signedWords(points)}: ${lines.map(({ name, actions }) => `${actions} ${name.toLowerCase()}`).join(", ")}`).join("; ");
/** The role line, after his stats' lines, and its name for screen readers (Craig, 18 Nov 2026);
 *  then the breakdown's last line, his stat points and role points together. */
export { roleLineLabel, TOTAL_WORDS as totalWords } from "../shared/words";
/** Under the role line, what role points are, always shown (Craig, 19 Nov 2026, on #2655). */
export { rolePointsExplained } from "../shared/match/words";
