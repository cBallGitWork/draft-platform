// What every screen says alike about a match: its sides, score, clock and commentary, a result and
// form, a player's points for it, and what his role points and stars mean.

import type { PlayingState } from "../../../convex/football/matches/matchScores";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import { shownPosition } from "../../../convex/positions/positionTables";
import { CLASSIC_SET_NAME } from "../../../convex/scoring/scoredUnder";
import type { CategoryWhy, Cut, PricedBy, SlotValue } from "../../../convex/scoring/scoring";
import { figureWords } from "../../../convex/shared/numberWords";
import { STARS_WINDOW } from "../../../convex/stars/stars";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import type { Result } from "../../../convex/table/standings";
import { shortThenLongName } from "../controls/words";
import { AREA_PLAYER_WORDS, listSeparator, matchEventWords, notYetWords, signedWords } from "../words";
import { weekdayTimeWords } from "../when/words";

/** Between the two sides of a match or a fixture: "Hull City v Everton". */
export const versusWords = "v";
/** Where his club plays a match, after the opponent's code (My team's tables and the player card). */
export const homeWords = "(H)";
export const awayWords = "(A)";
/** A match as its cell shows it: "CHE (H)". */
export const nextFixtureShort = (opponentCode: string, home: boolean) => `${opponentCode} ${home ? homeWords : awayWords}`;
/** A match cell waits for fixture difficulty (spec/12, Fixture difficulty: grey until a month's odds exist, S12.60). */
export const difficultyNotRatedWords = `difficulty ${notYetWords}`;
/** A match's or a fixture's score, the first side's then the other's: "2–1", or a matchup's
 *  points, which can fall below 0: "−2–5". */
export const scoreWords = (first: number, second: number) => `${figureWords(first)}–${figureWords(second)}`;
/** Each mark after a man's name, read out (spec/10 S10.9): one a goal, an assist or a card. */
export const markLabels = {
  goals: matchEventWords.goal,
  assists: matchEventWords.assist,
  yellowCards: matchEventWords.yellowCard,
  redCards: matchEventWords.redCard,
} as const;
/** After an own goal, which counts for the other side (S10.7). */
export const ownGoalWords = "(og)";
/** A match's score as the Premier League pages and Home show it, "2–1", once it has kicked off and
 *  both goals are read; null before kickoff or while a goal is unread, where they show "v". */
export const goalsWords = (score: { state: string; homeGoals: number | null; awayGoals: number | null } | null) =>
  score !== null && score.state !== "upcoming" && score.homeGoals !== null && score.awayGoals !== null
    ? scoreWords(score.homeGoals, score.awayGoals)
    : null;
/** Beside what is still being played: a live match's clock before it has a minute, a score that
 *  may still move (spec/07). */
export const liveWords = "Live";
/** Under points, or a table, that a live match may still move: the state, not how it works. */
export const provisionalWords = "Not final";
/** The same inside a line: "2026/27, GW9, not final". */
export const notFinalInLineWords = "not final";
/** A match at half-time and at full-time, short as a column says it and in full. */
export const halfTime = { short: "HT", long: "Half-time" } as const;
export const fullTime = { short: "FT", long: "Full-time" } as const;
/** A match's one clock while it is played, on the matchup and the Premier League's pages alike:
 *  "HT" at half-time; otherwise the newest read's whole minutes ("46'"), a half's `stoppage` time
 *  apart ("45+2'"); "Live" before it has any (spec/10 S10.21; #563, #781). */
export const clockWords = (state: PlayingState, minutes: number | null, stoppage = 0) => {
  if (state === "halfTime") return halfTime.short;
  if (minutes === null) return liveWords;
  return stoppage > 0 ? `${minutes - stoppage}+${stoppage}'` : `${minutes}'`;
};

/** A result as form shows it, and as a screen reader says it: league home's table and My team's
 *  header alike. */
export const resultWords: Record<Result, { short: string; long: string }> = {
  won: { short: "W", long: "won" },
  drawn: { short: "D", long: "drawn" },
  lost: { short: "L", long: "lost" },
};
/** A live result's chip, on hover: "won, Not final". */
export const liveResultWords = (result: Result) => `${resultWords[result].long}${listSeparator}${provisionalWords}`;
/** Form, with "Not final" after each result that can still change (`live`): "Form: won, Not final, lost". */
export const formLabel = (results: readonly Result[], live: readonly boolean[] = []) =>
  results.length === 0
    ? "No results yet"
    : `Form: ${results.map((result, index) => (live[index] ? liveResultWords(result) : resultWords[result].long)).join(listSeparator)}`;

/** A matchup's score head, and a player whose points don't count (the matchup and the Premier
 *  League's match page). */
export const SCORE_LABEL = "Score";
export const notCountingLabel = "not counting";
/** The vidiprinter (the matchup, league home, the Premier League's pages): its title, and when the
 *  stream falls behind or stops; points carry on (spec/10, The commentary). */
export const VIDIPRINTER_TITLE = "Live feed";
export const commentaryDelayedWords = "Commentary delayed";
export const noCommentaryWords = "No commentary yet.";
/** The matchup's and match page's scoreboards, while live points are held as last read (S10.12). */
export const livePointsDelayedWords = "Live points delayed";

/** A commissioner's override (spec/14 S14.3 to S14.6; #32, #903), of a player's points on his card
 *  and of a team's total on the matchup alike. */
export const overriddenWords = (points: number, reason: string) => `Overridden to ${figureWords(points)} in this league: ${reason}`;
export const overrideHint = "The whole league gets a letter saying what changed and why.";
export const overrideLabels = { match: "Match", points: "Points", reason: "Why" } as const;
export const overrideWords = "Override";
export const overriddenDoneWords = "Overridden. The league gets a letter saying why.";
export const overrideFailedWords = "The override couldn't be saved. Try again.";
/** Taking an override off (#903, spec/14 S14.5): "remove override button". */
export const removeOverrideWords = "Remove override";
export const removeOverrideFailedWords = "The override couldn't be removed. Try again.";
/** The team override, on the matchup and a total points league's Table (spec/14 S14.3 to S14.6,
 *  S14.46; #903): "set the total". */
export const OVERRIDE_TOTAL_TITLE = "Override total";
export const overrideTotalLabel = (teamName: string) => `${OVERRIDE_TOTAL_TITLE}: ${teamName}`;
export const removeTotalOverrideLabel = (teamName: string) => `${removeOverrideWords}: ${teamName}`;
export const overrideTotalLabels = { points: "Total", reason: overrideLabels.reason } as const;
export const totalOverrideRemovedWords = "Override removed. The scored total is back and the league got a letter.";
/** A player's points for a match whose record hasn't fully arrived, on hover. */
export const notArrivedWords = "His stats for this match aren't all in yet.";

/** Our own mechanics, one plain line each where a manager meets them, always shown (Craig, 18 Nov
 *  2026, on #2655; 19 Nov: "Always: one quiet line in place"): role points on the role card and the
 *  player card's role line; stars on the role card beside them, and the same words on Suits' and
 *  Best role's hover (spec/05 Roles). */
export const rolePointsExplained = "His role adds or takes points for how he does its job, on top of his stat points.";
export const starsExplained = `Stars rank him in a role against players in his area over his last ${STARS_WINDOW} matches. They never change his points.`;
export const roleFitExplained = `His stars for the role he plays. ${starsExplained}`;
export const bestRoleExplained = `The role he has the most stars for. ${starsExplained}`;

/** A match's breakdown (spec/14, On screen): the player card's, the matchup's and My team's Last GW
 *  block's (S12.44). One of his matches, opening its page, named by its clubs and score with its
 *  clock (the approved picture's "NFO 1–0 BRE 67'", "NFO 1–0 BRE FT"); before kickoff, "NFO v BRE
 *  Sat 3pm". With a club the football sync doesn't hold, by its kickoff alone ("Sat 3pm"). This is
 *  how a screen reader says it, each code then its club's name (S12.113). */
export const breakdownMatchWords = (match: NamedMatch) =>
  breakdownMatchParts(match)
    .map((part) => (part.kind === "club" ? shortThenLongName({ short: part.club.shortName, long: part.club.name }) : part.words))
    .join(" ");
type NamedMatch = Pick<MatchBreakdown, "home" | "away" | "homeName" | "awayName" | "kickoff" | "score">;
type MatchPart = { kind: "words" | "score" | "clock"; words: string } | { kind: "club"; club: { name: string; shortName: string } };
/** The same a part at a time, as the screen draws it (src/ui/match/MatchParts.tsx): the clubs' codes
 *  apart, and the matchup's picture colours its score and a live clock. */
export const breakdownMatchParts = ({ home, away, homeName, awayName, kickoff, score }: NamedMatch): MatchPart[] => {
  const plain = (words: string) => ({ kind: "words" as const, words });
  const club = (shortName: string, name: string) => ({ kind: "club" as const, club: { name, shortName } });
  if (home === null || away === null || homeName === null || awayName === null) return [plain(kickoff === null ? "His match" : weekdayTimeWords(kickoff))];
  if (score === null || score.state === "upcoming") return [club(home, homeName), plain(versusWords), club(away, awayName), ...(kickoff === null ? [] : [plain(weekdayTimeWords(kickoff))])];
  const goals = score.homeGoals !== null && score.awayGoals !== null ? { kind: "score" as const, words: scoreWords(score.homeGoals, score.awayGoals) } : plain(versusWords);
  const when = score.state === "fullTime" ? plain(fullTime.short) : { kind: "clock" as const, words: clockWords(score.state, score.minutes, score.stoppage) };
  return [club(home, homeName), goals, club(away, awayName), when];
};
/** Under best match, the lower of his double gameweek's two (spec/03; Craig, 6 Nov 2026). */
export const notCountedWords = "Not counted: best match";
/** A man or club with no match in a gameweek, short, as a status column or the game log's row says it. */
export const noMatchWords = "No match";
/** Where a club has none in the gameweek shown. */
export const noMatchThisWeekWords = `${noMatchWords} this gameweek`;
export const noMatchBreakdownWords = `${noMatchThisWeekWords}.`;
export const nothingEarnedWords = "No category earned him points.";
/** In its place for a man who never got on (S10.32). */
export const didNotPlayWords = "He didn't play.";
/** A match's one line where no category moved his points: he didn't play, or he did and earned none. */
export const noLinesWords = ({ didNotPlay }: Pick<MatchBreakdown, "didNotPlay">) => (didNotPlay ? didNotPlayWords : nothingEarnedWords);
/** Why a category's points are what they are (spec/14, On screen), after its name, with its points
 *  apart at the line's end (the approved picture): "1 at 5 each for Midfield", "4, 1 for every 3",
 *  "14, 2 for 10 or more and 2 for 12 or more, limited to 2", "90, 2 points for 60 minutes or more", "1 at 4 each for Defence, but
 *  none under 60 minutes", "2 at 1 each, right on its limit of 2": the last cost him
 *  nothing (#863). */
export const whyWords = ({ stat, why: { actions, value, pricedBy, cut } }: { stat: string; why: CategoryWhy }) =>
  `${valueWords(value, actions, stat === MINUTES_STAT)}${pricedByWords(pricedBy)}${cutWords(cut)}`;
/** A band of minutes says both its figures' units, as two bare numbers read as a riddle (S14.51). */
const bandWords = ({ atLeast, points }: { atLeast: number; points: number }, minutes: boolean) =>
  minutes
    ? `${figureWords(points)} ${points === 1 ? "point" : "points"} for ${figureWords(atLeast)} ${atLeast === 1 ? "minute" : "minutes"} or more`
    : `${figureWords(points)} for ${figureWords(atLeast)} or more`;
const valueWords = (value: SlotValue, actions: number, minutes: boolean) => {
  switch (value.shape) {
    case "perAction":
      return `${figureWords(actions)} at ${figureWords(value.points)} each`;
    case "perCount":
      return `${figureWords(actions)}, ${figureWords(value.points)} for every ${figureWords(value.every)}`;
    case "bands":
      return `${figureWords(actions)}, ${value.earned.length === 0 ? "no band reached" : value.earned.map((band) => bandWords(band, minutes)).join(" and ")}`;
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
      return `, limited to ${figureWords(cut.limit)}`;
    case "min":
      return `, no lower than ${figureWords(cut.limit)}`;
    case "atMax":
    case "atMin":
      return `, right on its limit of ${figureWords(cut.limit)}`;
  }
};
/** The breakdown's last line: the version of the site's scoring the match was scored under, null
 *  before its first change, when there is only one (`S14.45`), or, in a classic league, classic's own
 *  set (spec/22 `S22.13`). */
export function scoredUnderWords(version: string | null): string | null {
  if (version === CLASSIC_SET_NAME) return "Scored under classic scoring";
  return version === null ? null : `Scored under version ${version}`;
}
/** A role's points, signed: "+2", "−1", "0". */
export const adjustmentWords = signedWords;
/** What made his role's points, each side that moved him with its stats (Craig, 5 Nov 2026): "+2:
 *  1 goal in box, 1 shot on target in box; −1: 1 big chance missed". */
export const roleMadeOfWords = (sides: readonly { points: number; lines: readonly { name: string; actions: number }[] }[]) =>
  sides.map(({ points, lines }) => `${signedWords(points)}: ${lines.map(({ name, actions }) => `${actions} ${name.toLowerCase()}`).join(", ")}`).join("; ");
