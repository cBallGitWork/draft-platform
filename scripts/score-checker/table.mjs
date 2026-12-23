// Results and the league table from each gameweek's totals (spec/09; spec/03, tie-breaks), importing
// nothing of the site's (values.mjs says why).

import { inTenths } from "./points.mjs";

const WIN = 3;
const DRAW = 1;
/** The opponent an odd team out plays: the league's average (S09.4). */
export const AVERAGE = "leagueAverage";
/** What adding tenths can leave behind: two sums this close are level. */
const LEVEL = 1e-9;

/** Every game with its scores: `{ team, opponent, for, against }`, one a side, so a game between two
 *  teams is two of them. `gameweeks` are `{ fixtures: [{ team, opponent }], totals: Map }`. */
function sidesOf(gameweeks) {
  return gameweeks.flatMap(({ fixtures, totals }) => {
    const playing = [...new Set(fixtures.flatMap(({ team, opponent }) => [team, opponent]))].filter((team) => team !== AVERAGE);
    const average = inTenths(playing.reduce((sum, team) => sum + totals.get(team), 0) / playing.length);
    const scoreOf = (team) => (team === AVERAGE ? average : totals.get(team));
    return fixtures.flatMap(({ team, opponent }) =>
      [[team, opponent], [opponent, team]]
        .filter(([side]) => side !== AVERAGE)
        .map(([side, other]) => ({ team: side, opponent: other, for: scoreOf(side), against: scoreOf(other) })),
    );
  });
}

function rowOf(team, sides) {
  const row = { team, won: 0, drawn: 0, lost: 0, points: 0, pointsFor: 0, pointsAgainst: 0 };
  for (const side of sides.filter((each) => each.team === team)) {
    const margin = side.for - side.against;
    const result = Math.abs(margin) < LEVEL ? "drawn" : margin > 0 ? "won" : "lost";
    row[result]++;
    row.pointsFor += side.for;
    row.pointsAgainst += side.against;
  }
  return { ...row, points: row.won * WIN + row.drawn * DRAW, pointsFor: inTenths(row.pointsFor), pointsAgainst: inTenths(row.pointsAgainst) };
}

/** Splits `rows` into groups level on `measure`, best first. */
function split(rows, measure) {
  const groups = [];
  for (const row of rows.toSorted((one, other) => measure(other) - measure(one))) {
    const last = groups.at(-1);
    if (last && Math.abs(measure(last[0]) - measure(row)) < LEVEL) last.push(row);
    else groups.push([row]);
  }
  return groups;
}

/** The table, best first: 3 for a win, 1 for a draw, then the league's own tie-breaks in its order.
 *  Teams level on all of them share a `place`. */
export function headToHeadTable(teams, gameweeks, tieBreaks) {
  const sides = sidesOf(gameweeks);
  const measures = {
    pointsFor: () => (row) => row.pointsFor,
    pointsAgainst: () => (row) => -row.pointsAgainst,
    // Table points from the games these teams have played among themselves.
    headToHead: (level) => {
      const among = new Set(level.map(({ team }) => team));
      const inside = sides.filter(({ team, opponent }) => among.has(team) && among.has(opponent));
      return (row) => rowOf(row.team, inside).points;
    },
  };
  let groups = split(teams.map((team) => rowOf(team, sides)), (row) => row.points);
  for (const tieBreak of tieBreaks) groups = groups.flatMap((level) => (level.length === 1 ? [level] : split(level, measures[tieBreak](level))));
  return placed(groups);
}

/** A total-points league's table: every gameweek's total added up. */
export function totalPointsTable(teams, gameweeks) {
  const rows = teams.map((team) => ({ team, points: inTenths(gameweeks.reduce((sum, { totals }) => sum + (totals.get(team) ?? 0), 0)) }));
  return placed(split(rows, (row) => row.points));
}

function placed(groups) {
  let place = 1;
  return groups.flatMap((level) => {
    const at = place;
    place += level.length;
    return level.map((row) => ({ ...row, place: at }));
  });
}
