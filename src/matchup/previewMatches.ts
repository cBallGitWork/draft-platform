// The matchup preview's matches (preview.ts): Football's gameweek (../competition/preview.ts),
// each match's clock, score and lines as the matchup reads them now or in its replay (#2455). Each
// match comes with its goals at full time, home first, which preview.ts reads from Football's.

import { FEED_TYPE, fullTimeWords, halfTimeWords, kickOffWords, matchScoreWords, withFullTimePoints, withKickOffMen } from "../../convex/football/matches/commentary";
import { HALF_MINUTES } from "../../convex/shared/time";
import type { MatchBreakdown } from "../../convex/matchup/matchupShape";
import type { MatchStats } from "../../convex/scoring/values";
import { CLEAN_SHEETS, GOALS, MINUTES_STAT } from "../../convex/stats/matchRecords";
import type { GameweekMatch } from "../competition/seam";
import type { Man } from "./previewMen";

/** A match of Football's gameweek and its goals at full time, home first. */
export type ReplayMatch = GameweekMatch & { fullTime: readonly [number, number] };

/** How long a man's match runs, stoppage time in, and how far apart the replay kicks Football's
 *  kickoff times off. */
export const MATCH_MINUTES = 95;
export const KICKOFF_GAP = 30;

/** Where the matchup stands: as Football's gameweek does now, or `minute` minutes into the replay. */
export type Clock = { kind: "now" } | { kind: "replay"; minute: number };

/** The gameweek's kickoff times, earliest first: the replay's kickoffs, one each. */
export const kickoffsOf = (matches: readonly GameweekMatch[]) => [...new Set(matches.map(({ kickoff }) => kickoff))].toSorted((one, other) => (one ?? 0) - (other ?? 0));

/** The minutes each side of a match scores in, home first: its full-time goals spread over the
 *  match, all before Football's clock while it is being played, so its score stands as Football's. */
function goalMinutes(match: ReplayMatch): [number[], number[]] {
  const playing = match.score?.state === "live" || match.score?.state === "halfTime";
  const upTo = playing ? (match.score?.minutes ?? 90) : 90;
  const spread = (goals: number, side: number) => Array.from({ length: goals }, (_, goal) => 1 + Math.floor(((upTo - 2) * (2 * goal + 1 + side)) / (2 * goals + 2)));
  const [home, away] = match.fullTime;
  return [spread(home, 0), spread(away, 1)];
}

/** A match's score `played` minutes in: Football's now; in the replay, its goals so far. */
export function scoreAt(match: ReplayMatch, played: number, clock: Clock): MatchBreakdown["score"] {
  const { score } = match;
  if (played < 0 || score === null || (score.state === "upcoming" && clock.kind === "now")) return null;
  if (clock.kind === "now" && score.state !== "upcoming") return { ...score, state: score.state };
  const [home, away] = goalMinutes(match);
  const goals = (minutes: readonly number[]) => minutes.filter((at) => at <= played).length;
  return { state: played <= MATCH_MINUTES ? "live" : "fullTime", homeGoals: goals(home), awayGoals: goals(away), minutes: Math.min(played, MATCH_MINUTES) };
}

/** A goal: its minute, its club, and the man who scored it, null for one none of the men scored. */
export type Goal = { minute: number; club: GameweekMatch["home"]; scorer: Man | null };

/** A match's goals, worked out once: each club's first goals are its men's, as many as `goalsBy`
 *  gives each (his player card's at full time, #2478), forwards first; the rest the club's. */
export function goalsOf(match: ReplayMatch, men: readonly Man[], goalsBy: (man: Man) => number): Goal[] {
  const forwardsFirst = (man: Man) => (man.area === "attack" ? 0 : 1);
  const [homeMinutes, awayMinutes] = goalMinutes(match);
  const clubGoals = (minutes: number[], club: GameweekMatch["home"]) => {
    const scorers = men
      .filter((man) => man.clubId === club.clubId)
      .toSorted((one, other) => forwardsFirst(one) - forwardsFirst(other))
      .flatMap((man) => Array.from({ length: goalsBy(man) }, () => man));
    return minutes.map((minute, goal) => ({ minute, club, scorer: scorers[goal] ?? null }));
  };
  return [...clubGoals(homeMinutes, match.home), ...clubGoals(awayMinutes, match.away)];
}

/** His record `played` minutes into a match of the replay, from his card's at full time: his
 *  minutes so far, his goals at their lines' minutes, no clean sheet before full time, and the rest
 *  of his figures coming in step with the clock. */
export function recordAt(fullTime: MatchStats, played: number, goals: readonly Goal[], code: number): MatchStats {
  const scoredSoFar = goals.filter(({ minute, scorer }) => scorer?.playerId === code && minute <= played).length;
  const soFar = (stat: string, count: number) =>
    stat === MINUTES_STAT ? Math.min(count, played) : stat === GOALS ? scoredSoFar : stat === CLEAN_SHEETS ? 0 : Math.round((count * played) / MATCH_MINUTES);
  return Object.fromEntries(Object.entries(fullTime).map(([stat, count]) => [stat, soFar(stat, count)]));
}

/** The record of a man who sits his match out. */
export const SAT_OUT: MatchStats = { [MINUTES_STAT]: 0 };

/** A match's lines, by its minute, each with the men it is about, its scorer and, on a goal, the score it made: kickoff with the `men` in it, each goal, named for its scorer or
 *  else his club, half-time, and full time with the points of those who played, most first, as the
 *  server's are (convex/matchup/vidiprinter.ts). */
export function linesOf(match: ReplayMatch, goals: readonly Goal[], men: readonly { playerId: number; name: string; points: number | null }[]): { minute: number; text: string; about: number[]; scorer: number | null; score?: string }[] {
  const { home, away } = match;
  const played = men.flatMap((man) => (man.points === null ? [] : [{ ...man, points: man.points }])).toSorted((one, other) => other.points - one.points);
  const [homeAtFullTime, awayAtFullTime] = match.fullTime;
  const clubs = { home: home.shortName, away: away.shortName };
  const inOrder = goals.toSorted((one, other) => one.minute - other.minute);
  const scoreAfter = (count: number) => {
    const homeGoals = inOrder.slice(0, count).filter(({ club }) => club.clubId === home.clubId).length;
    return matchScoreWords({ ...clubs, homeGoals, awayGoals: count - homeGoals });
  };
  const firstHalf = goals.filter(({ minute }) => minute <= HALF_MINUTES);
  const homeAtHalfTime = firstHalf.filter(({ club }) => club.clubId === home.clubId).length;
  const atHalfTime = { home: home.shortName, away: away.shortName, homeGoals: homeAtHalfTime, awayGoals: firstHalf.length - homeAtHalfTime };
  return [
    { minute: 0, text: withKickOffMen(kickOffWords({ home: home.shortName, away: away.shortName }), men.map(({ name }) => name)), about: men.map(({ playerId }) => playerId), scorer: null },
    ...inOrder.map(({ minute, club, scorer }, index) => ({ minute, score: scoreAfter(index + 1), text: `${minute}' GOAL ${scorer?.name ?? club.shortName}`, about: scorer === null ? [] : [scorer.playerId], scorer: scorer?.playerId ?? null })),
    { minute: HALF_MINUTES, text: halfTimeWords({ minute: HALF_MINUTES, addedMinute: null, type: FEED_TYPE.end1 }, atHalfTime), about: [], scorer: null },
    {
      minute: MATCH_MINUTES,
      text: withFullTimePoints(fullTimeWords({ home: home.shortName, away: away.shortName, homeGoals: homeAtFullTime, awayGoals: awayAtFullTime }), played),
      about: played.map(({ playerId }) => playerId),
      scorer: null,
    },
  ];
}
