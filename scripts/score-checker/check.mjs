// Checks a league's saved gameweeks against its own working from the rules, given the rows as the
// deployment holds them (scripts/score-checker.mjs reads them), importing nothing of the site's
// (values.mjs says why). Only a final gameweek has saved scores to check.

import { formationOf } from "./formation.mjs";
import { AVERAGE, headToHeadTable, totalPointsTable } from "./table.mjs";
import { teamGameweek } from "./team.mjs";
import { CLASSIC_SET, FIRST_LINE_LIMITS, FIRST_SET } from "./values.mjs";

const MINUTE_MS = 60_000;
/** The site's one deadline for a scoring version, whatever a league's own is (S14.18). */
const SITE_DEADLINE_MS = 15 * MINUTE_MS;
const FIX = "fix";
const TOTAL_POINTS = "totalPoints";

/** The league's rules in a gameweek: its first, then each later save's changes, from the gameweek
 *  each counts from (spec/03). */
export function rulesIn(rows, gameweek) {
  return rows
    .filter((row) => row.fromGameweek <= gameweek)
    .toSorted((one, other) => one.fromGameweek - other.fromGameweek || one._creationTime - other._creationTime)
    .reduce((rules, row) => ({ ...rules, ...(row.rules ?? row.changes) }), {});
}

/** The scoring set in force in a gameweek of this start: the newest patch by the site's deadline, or fix by the
 *  time the gameweek went final (S14.1, S14.18, S14.39, S14.41); the first set before any. */
export function setIn(versions, start) {
  if (versions.length === 0) return FIRST_SET;
  const { firstKickoff, finalAt = Infinity } = start;
  const reaches = ({ kind, takesEffectAt }) => takesEffectAt <= (kind === FIX ? finalAt : firstKickoff - SITE_DEADLINE_MS);
  return versions.filter(reaches).toSorted((one, other) => one.takesEffectAt - other.takesEffectAt).at(-1)?.scoring ?? FIRST_SET;
}

/** The bench in the manager's order, then anyone who joined since, as the deadline kept them. */
function benchOf(lineup, kept) {
  const starting = lineup.starters.map(({ playerCode }) => playerCode);
  const since = kept.bench.map(({ playerCode }) => playerCode).filter((code) => !lineup.bench.includes(code) && !starting.includes(code));
  return [...lineup.bench, ...since];
}

/** Each man's matches in the gameweek that weren't called off: an abandoned one never happened (S05.7). */
function recordsByMan(records, abandoned) {
  const called = new Set(abandoned.map(({ fixtureCode }) => fixtureCode));
  return Map.groupBy(records.filter(({ fixtureCode }) => !called.has(fixtureCode)), ({ playerCode }) => playerCode);
}

/** Why a team's gameweek can't be worked out, or null when it can. */
function missing(league, week, teamId) {
  if (!week.finalScores.some((row) => row.teamId === teamId)) return "no score saved";
  if (lineupIn(league, week, teamId) === undefined) return null;
  if (keptOf(week, teamId)?.players === undefined) return "its squad wasn't kept at the deadline";
  if (league.siteScoring.length > 0 && week.start === undefined) return "no start saved, so no telling which scoring it plays";
  return null;
}

const keptOf = (week, teamId) => week.deadlineStars.find((row) => row.teamId === teamId);
const lineupIn = (league, week, teamId) =>
  league.lineups
    .filter((row) => row.teamId === teamId && row.fromGameweek <= week.gameweek)
    .toSorted((one, other) => one.fromGameweek - other.fromGameweek)
    .at(-1);

/** A classic league's starters by team in the gameweek, whose lines are read where one has left his
 *  squad (score-checker.mjs); none in any other league. */
export function classicStarters(league, gameweek) {
  if (!rulesIn(league.leagueRules, gameweek).classic) return [];
  return league.teams.map(({ _id }) => ({ teamId: _id, codes: (lineupIn(league, { gameweek }, _id)?.starters ?? []).map(({ playerCode }) => playerCode) }));
}

/** One team's gameweek by the rules: a team with no lineup, its squad not drafted yet, has nobody to score. */
function workedOut(league, week, teamId) {
  const lineup = lineupIn(league, week, teamId);
  if (lineup === undefined) return { total: 0, men: [] };
  const kept = keptOf(week, teamId);
  const rules = rulesIn(league.leagueRules, week.gameweek);
  const set = rules.classic ? CLASSIC_SET : setIn(league.siteScoring, week.start);
  const formation = formationOf(lineup.starters, lineup.instructions, rules.presets);
  return teamGameweek({
    team: {
      slots: lineup.starters,
      bench: benchOf(lineup, kept),
      men: new Map(kept.players.map((man) => [man.playerCode, man])),
      stars: new Map(kept.bench.map(({ playerCode, stars }) => [playerCode, stars])),
      limits: rules.classic ? (rules.lineLimits ?? FIRST_LINE_LIMITS) : rules.areaLimits,
      classic: rules.classic,
      leftLines: new Map(week.leftLines),
      // A gameweek whose deadline passed before men could play out of position is worked out without it.
      outOfPosition: kept.outOfPosition === true,
      instructions: formation.instructions,
      // Two at the back's prices came in with the instructions' own values (Craig, 9 Nov 2026, on #990).
      backLine: set.instructions === undefined ? null : formation.backLine,
    },
    records: recordsByMan(week.records, league.abandonedMatches),
    set,
    doubleGameweek: rules.doubleGameweek,
    overrides: new Map(league.pointsOverrides.map(({ fixtureCode, playerCode, points }) => [`${fixtureCode}/${playerCode}`, points])),
    teamOverride: league.teamOverrides.find((row) => row.gameweek === week.gameweek && row.teamId === teamId)?.points,
  });
}

/** What's wrong with who plays whom: every team plays, as often as the rest, and only its own league's. */
function fixtureFaults(league, week) {
  if (week.fixtures === undefined) return [];
  const sides = week.fixtures.flatMap(({ team, opponent }) => [team, opponent]).filter((side) => side !== AVERAGE);
  const games = league.teams.map(({ _id }) => sides.filter((side) => side === _id).length);
  const uneven = games.some((count) => count !== games[0]) || sides.some((side) => !league.teams.some(({ _id }) => _id === side));
  const itself = week.fixtures.some(({ team, opponent }) => team === opponent);
  return uneven || itself ? ["the teams don't all play the same number of games"] : [];
}

/**
 * One final gameweek checked. `wrong` is each team whose saved score isn't what the rules give, with the
 * working; `unknown` each that can't be worked out; `faults` anything else that doesn't add up; `worked`
 * every team's working.
 */
export function checkGameweek(league, week) {
  const wrong = [];
  const unknown = [];
  const worked = [];
  const totals = new Map();
  for (const { _id: teamId, name } of league.teams) {
    const saved = week.finalScores.find((row) => row.teamId === teamId)?.points;
    const why = missing(league, week, teamId);
    if (why !== null) {
      unknown.push({ name, why });
      totals.set(teamId, saved ?? 0);
      continue;
    }
    const working = { name, saved, ...workedOut(league, week, teamId) };
    worked.push(working);
    if (saved !== working.total) wrong.push(working);
    totals.set(teamId, working.total);
  }
  const scoredFrom = new Set(week.finalScores.flatMap(({ fixtureCodes }) => fixtureCodes));
  const matches = new Set(week.matches.map(({ code }) => code));
  const faults = fixtureFaults(league, week);
  if (scoredFrom.symmetricDifference(matches).size > 0) faults.push(`it was scored from ${scoredFrom.size} matches, and it has ${matches.size}`);
  return { gameweek: week.gameweek, teams: league.teams.length, wrong, unknown, faults, worked, totals };
}

/** The table after these gameweeks, from the checker's own totals: `checked` is what `checkGameweek` gave. */
export function tableAfter(league, weeks, checked) {
  const teams = league.teams.map(({ _id }) => _id);
  const rules = rulesIn(league.leagueRules, Math.max(...weeks.map(({ gameweek }) => gameweek)));
  const gameweeks = weeks.map(({ gameweek, fixtures = [] }) => ({ fixtures, totals: checked.find((each) => each.gameweek === gameweek).totals }));
  const rows = rules.format === TOTAL_POINTS ? totalPointsTable(teams, gameweeks) : headToHeadTable(teams, gameweeks, rules.tieBreaks);
  return rows.map((row) => ({ ...row, name: league.teams.find(({ _id }) => _id === row.team).name }));
}
