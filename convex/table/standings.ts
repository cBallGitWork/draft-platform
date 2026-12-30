import { LEAGUE_AVERAGE, type GameweekFixtures } from "./roundRobin";
import { inTenths } from "../scoring/values";
import { rankedGroups } from "../shared/groupedBy";
import type { GameMode } from "../rules/gameMode";

// The league's table (#33; spec/09, spec/03). A head-to-head table is a real football table: 3
// points for a win, 1 for a draw, none for a loss, equal scores a draw; teams level on points are
// told apart by the league's tie-breaks, in the league's order. A total-points table ranks by
// points for. It takes the teams' scores as given: nothing here reads where they come from. Which
// score wins is the league's (gameMode.ts's `higherWins`, #1582): the higher in every league today.
// Pure: no I/O.

/** The standings' tie-breaks a league lists, in its own order (spec/03): a league's rule. */
export const TIE_BREAKS = ["pointsFor", "headToHead", "pointsAgainst"] as const;
export type TieBreak = (typeof TIE_BREAKS)[number];

/** A matchup's points: a real football table's (spec/09, 21 Oct 2026), the same in every league. */
export const MATCHUP_POINTS = { win: 3, draw: 1, loss: 0 } as const;

/** Each team's score in each gameweek scored so far: gameweek to team to points. A gameweek
 *  missing has no scores yet, and counts for nothing. */
export type GameweekScores<Team> = ReadonlyMap<number, ReadonlyMap<Team, number>>;

export type TableRow<Team> = {
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  /** Points for less points against: the table's goal difference. */
  difference: number;
  /** The table's points: from matchups head-to-head, the team's score in total points. */
  points: number;
};

type Meeting<Team> = { team: Team; opponent: Team; teamScore: number; opponentScore: number };

const emptyRow = <Team>(team: Team): TableRow<Team> => ({
  team,
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  difference: 0,
  points: 0,
});

/** Which score wins in a league: gameMode.ts's answer, the one thing the table asks of it. */
export type Winner = Pick<GameMode, "higherWins">;

/** The points a score earns against another, in a league where `mode` says which score wins. */
function matchupPoints(mode: Winner, score: number, against: number): number {
  if (mode.higherWins ? score > against : score < against) return MATCHUP_POINTS.win;
  return score === against ? MATCHUP_POINTS.draw : MATCHUP_POINTS.loss;
}

function addResult<Team>(mode: Winner, row: TableRow<Team>, score: number, against: number): void {
  const earned = matchupPoints(mode, score, against);
  row.played += 1;
  if (earned === MATCHUP_POINTS.win) row.won += 1;
  else if (earned === MATCHUP_POINTS.draw) row.drawn += 1;
  else row.lost += 1;
  row.points += earned;
  row.pointsFor = inTenths(row.pointsFor + score);
  row.pointsAgainst = inTenths(row.pointsAgainst + against);
  row.difference = inTenths(row.pointsFor - row.pointsAgainst);
}

/** A team's score in a gameweek scored; one missing from it is the caller's bug. */
function scoreIn<Team>(scores: ReadonlyMap<Team, number>, team: Team, gameweek: number): number {
  const score = scores.get(team);
  if (score === undefined) throw new Error(`Gameweek ${gameweek} has scores, but none for ${String(team)}`);
  return inTenths(score);
}

/** The teams a gameweek's league average is over: each in its fixtures or on a bye, once, in that
 *  order. A gameweek begun has its fixtures as stored then (playedFixtures.ts), so a team that
 *  joined since, scored 0 there, is no part of it, while one drawn then with no lineup counts its
 *  0. One not yet stored is drawn from today's teams, each in a fixture or on a bye, so it gives
 *  every team, as the average always counted. */
export function teamsInGameweek<Team>({ fixtures, byes }: GameweekFixtures<Team>): Team[] {
  const named = fixtures.flatMap(({ team, opponent }) => (opponent === LEAGUE_AVERAGE ? [team] : [team, opponent]));
  return [...new Set([...named, ...byes])];
}

/** The league's average score in a gameweek, each of `teams` counted once, kept in tenths as
 *  points are. A team has one score a gameweek however many games it plays, and plays the average
 *  once a gameweek at most (roundRobin.ts never leaves a team over twice in one). */
export function averageOf<Team>(teams: readonly Team[], scores: ReadonlyMap<Team, number>, gameweek: number): number {
  const total = teams.reduce((sum, team) => sum + scoreIn(scores, team, gameweek), 0);
  return inTenths(total / teams.length);
}

/** Both sides' scores in a fixture of a gameweek scored: `team`'s, and its opponent's or, against
 *  the league's average, the average over `teams` (the gameweek's own, `teamsInGameweek`). The one
 *  score step the table, the form chips and the fixtures list (teamGames.ts's `gameScore`) share. */
export function fixtureScores<Team>(
  teams: readonly Team[],
  scored: ReadonlyMap<Team, number>,
  gameweek: number,
  team: Team,
  opponent: Team | typeof LEAGUE_AVERAGE,
): { team: number; opponent: number } {
  const own = scoreIn(scored, team, gameweek);
  return { team: own, opponent: opponent === LEAGUE_AVERAGE ? averageOf(teams, scored, gameweek) : scoreIn(scored, opponent, gameweek) };
}

/** A fixture of a gameweek scored, with both sides' scores. */
type ScoredMeeting<Team> = { team: Team; opponent: Team | typeof LEAGUE_AVERAGE; teamScore: number; opponentScore: number };

/** Each fixture of every gameweek scored in `schedule`, in order, with both sides' scores: what
 *  `headToHeadTable` and `formOf` both count. A gameweek with no scores yet gives none. */
function* scoredMeetings<Team>(schedule: readonly GameweekFixtures<Team>[], scores: GameweekScores<Team>): Generator<ScoredMeeting<Team>> {
  for (const drawn of schedule) {
    const { gameweek, fixtures } = drawn;
    const scored = scores.get(gameweek);
    if (scored === undefined) continue;
    const teams = teamsInGameweek(drawn);
    for (const { team, opponent } of fixtures) {
      const both = fixtureScores(teams, scored, gameweek, team, opponent);
      yield { team, opponent, teamScore: both.team, opponentScore: both.opponent };
    }
  }
}

/** The head-to-head table: each fixture of a gameweek scored counts once for each team in it; the
 *  team left over plays the league's average of the gameweek's teams (`teamsInGameweek`), or, on a
 *  bye, nothing. Ranked by the table's points, higher first, then by the league's tie-breaks. */
export function headToHeadTable<Team>(
  mode: Winner,
  teams: readonly Team[],
  schedule: readonly GameweekFixtures<Team>[],
  scores: GameweekScores<Team>,
  tieBreaks: readonly TieBreak[],
): TableRow<Team>[] {
  const rows = new Map(teams.map((team) => [team, emptyRow(team)]));
  const rowOf = (team: Team) => {
    const row = rows.get(team);
    if (row === undefined) throw new Error(`${String(team)} has a fixture but isn't one of the league's teams`);
    return row;
  };
  const meetings: Meeting<Team>[] = [];
  for (const { team, opponent, teamScore, opponentScore } of scoredMeetings(schedule, scores)) {
    addResult(mode, rowOf(team), teamScore, opponentScore);
    if (opponent === LEAGUE_AVERAGE) continue;
    addResult(mode, rowOf(opponent), opponentScore, teamScore);
    meetings.push({ team, opponent, teamScore, opponentScore });
  }
  const byPoints = rankedGroups([...rows.values()], (row) => row.points);
  return byPoints.flatMap((level) => brokenTies(mode, level, tieBreaks, meetings));
}

/** How many results a team's form shows, its latest (spec/12, League home: "each team's form"). */
export const FORM_RESULTS = 5;

/** A matchup's result for one team in it. */
export const RESULTS = ["won", "drawn", "lost"] as const;
export type Result = (typeof RESULTS)[number];

/** A matchup's result for the team that scored `score` against `against`: by the points it earns. */
export function resultOf(mode: Winner, score: number, against: number): Result {
  const earned = matchupPoints(mode, score, against);
  if (earned === MATCHUP_POINTS.win) return "won";
  return earned === MATCHUP_POINTS.draw ? "drawn" : "lost";
}

/** Each team's form in a head-to-head league: its latest FORM_RESULTS results, oldest first, over
 *  the same fixtures `headToHeadTable` counts (the league's average a matchup, a bye none). A team
 *  with two games in a gameweek has two results in it, in the fixtures' order. */
export function formOf<Team>(
  mode: Winner,
  teams: readonly Team[],
  schedule: readonly GameweekFixtures<Team>[],
  scores: GameweekScores<Team>,
): Map<Team, Result[]> {
  const form = new Map(teams.map((team): [Team, Result[]] => [team, []]));
  const add = (team: Team, result: Result) => {
    const results = form.get(team);
    if (results === undefined) throw new Error(`${String(team)} has a fixture but isn't one of the league's teams`);
    results.push(result);
  };
  for (const { team, opponent, teamScore, opponentScore } of scoredMeetings(schedule, scores)) {
    add(team, resultOf(mode, teamScore, opponentScore));
    if (opponent !== LEAGUE_AVERAGE) add(opponent, resultOf(mode, opponentScore, teamScore));
  }
  return new Map([...form].map(([team, results]) => [team, results.slice(-FORM_RESULTS)]));
}

/** The total-points table: each team's points for, over the gameweeks scored, the winning score
 *  (the highest, `higherWins`) first. */
export function totalPointsTable<Team>(mode: Winner, teams: readonly Team[], scores: GameweekScores<Team>): TableRow<Team>[] {
  const rows = teams.map((team) => {
    const row = emptyRow(team);
    for (const [gameweek, scored] of scores) {
      row.played += 1;
      row.pointsFor = inTenths(row.pointsFor + scoreIn(scored, team, gameweek));
    }
    row.difference = row.pointsFor; // nobody scores against a team in total points
    row.points = row.pointsFor;
    return row;
  });
  return rankedGroups(rows, (row) => (mode.higherWins ? row.points : -row.points)).flat();
}

/** The order the table and Manager of the Month take their teams in, so teams still level after
 *  every tie-break stand in it: the reverse of the draft order, the team that drafted last higher
 *  (S03.16). The bid order isn't this: there the team that drafted last bids first (S08.18). */
export const levelOrder = <Team>(draftOrder: readonly Team[]): Team[] => draftOrder.toReversed();

/** Teams level on points, ordered by the first tie-break, those still level by the next, and so
 *  on; any still level after the last stay in the order given (the table's `levelOrder`). The
 *  tie-breaks' points for and against rank as they do whichever score wins: the modes' grill
 *  settles those. */
function brokenTies<Team>(
  mode: Winner,
  level: TableRow<Team>[],
  tieBreaks: readonly TieBreak[],
  meetings: readonly Meeting<Team>[],
): TableRow<Team>[] {
  const [first, ...rest] = tieBreaks;
  if (level.length < 2 || first === undefined) return level;
  const key = tieBreakKey(mode, first, level, meetings);
  return rankedGroups(level, key).flatMap((stillLevel) => brokenTies(mode, stillLevel, rest, meetings));
}

/** What a tie-break ranks by, higher first: the most points for, the fewest points against, or
 *  the most points in the matchups between the teams level. */
function tieBreakKey<Team>(
  mode: Winner,
  tieBreak: TieBreak,
  level: readonly TableRow<Team>[],
  meetings: readonly Meeting<Team>[],
): (row: TableRow<Team>) => number {
  switch (tieBreak) {
    case "pointsFor":
      return (row) => row.pointsFor;
    case "pointsAgainst":
      return (row) => -row.pointsAgainst;
    case "headToHead": {
      const levelTeams = new Set(level.map((row) => row.team));
      const among = meetings.filter(({ team, opponent }) => levelTeams.has(team) && levelTeams.has(opponent));
      return (row) =>
        among.reduce((sum, meeting) => {
          if (meeting.team === row.team) return sum + matchupPoints(mode, meeting.teamScore, meeting.opponentScore);
          if (meeting.opponent === row.team) return sum + matchupPoints(mode, meeting.opponentScore, meeting.teamScore);
          return sum;
        }, 0);
    }
  }
}
