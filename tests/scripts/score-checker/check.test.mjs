import { expect, test } from "vitest";
import { checkGameweek, rulesIn, setIn, tableAfter } from "../../../scripts/score-checker/check.mjs";
import { FIRST_SET } from "../../../scripts/score-checker/values.mjs";

// The score checker on one gameweek worked out by hand from spec/14's first set, and on what else can be
// wrong with a saved gameweek.

const HOUR = 3_600_000;
const FIRST_KICKOFF = Date.UTC(2026, 11, 26, 15);
const FINAL_AT = FIRST_KICKOFF + 48 * HOUR;
const MATCH = 501;
const SECOND_MATCH = 502;
const played = (minutes, stats = {}) => ({ minutes, ...stats });

/** Each man: his slot (none for the bench), his position, his match's stats (null: not in the squad that
 *  day), and what spec/14 makes of it by hand. A 4-4-2. */
const TEAM = [
  { slot: "goalkeeper/centre", positions: ["GK"], stats: played(90, { clean_sheets: 1, saves: 4 }) }, // 2 + 4 + 1 = 7
  { slot: "defence/left", positions: ["FB"], stats: played(90, { goals_conceded: 3, assists: 1 }) }, // 2 - 1 + 3 = 4
  { slot: "defence/leftCentre", positions: ["CB"], stats: played(90, { clean_sheets: 1, goals_scored: 1 }) }, // 2 + 4 + 6 = 12
  { slot: "defence/rightCentre", positions: ["CB"], stats: played(59, { clean_sheets: 1 }) }, // 1, off before the hour
  { slot: "defence/right", positions: ["FB"], stats: played(90, { yellow_cards: 1 }) }, // 2 - 1 = 1
  { slot: "midfield/left", positions: ["W"], stats: played(90, { goals_scored: 1 }) }, // 2 + 5 = 7
  { slot: "midfield/leftCentre", positions: ["CM"], stats: played(70, { yellow_cards: 1, second_yellow: 1 }) }, // 2 - 3 = -1 (S14.27)
  { slot: "midfield/rightCentre", positions: ["CM"], stats: played(90, { clean_sheets: 1 }) }, // 2 + 1 = 3
  { slot: "midfield/right", positions: ["WM"], stats: null }, // the second winger on the bench comes on for him
  { slot: "attack/leftCentre", positions: ["ST"], stats: played(90, { goals_scored: 2 }) }, // 2 + 8 = 10
  { slot: "attack/rightCentre", positions: ["ST"], stats: played(90, { penalties_missed: 1 }), second: played(61, { goals_scored: 1 }) }, // 0, then 6
  { positions: ["W"], stats: null },
  { positions: ["CB"], stats: played(90, { goals_scored: 3 }) }, // can't play wide in midfield
  { positions: ["W"], stats: played(30, { assists: 1 }) }, // 1 + 3 = 4
].map((man, at) => ({ ...man, playerCode: at + 1 }));
const BY_HAND = 7 + 4 + 12 + 1 + 1 + 7 - 1 + 3 + 4 + 10 + 6;
const STRIKER = 10;

const recordOf = (fixtureCode, playerCode, stats) => ({ fixtureCode, playerCode, played: stats !== null, started: stats !== null, stats: stats ?? {} });
const slotOf = ({ slot, playerCode }) => ({ area: slot.split("/")[0], lane: slot.split("/")[1], playerCode });
const limits = Object.fromEntries(["goalkeeper", "defence", "defensiveMidfield", "midfield", "attackingMidfield", "attack"].map((area) => [area, { minimum: 0, maximum: 5 }]));

function world({ saved = BY_HAND, league = {}, week = {} } = {}) {
  return [
    {
      teams: [{ _id: "a", name: "Team A" }],
      leagueRules: [{ _creationTime: 1, fromGameweek: 1, rules: { presets: [], areaLimits: limits, doubleGameweek: "bothMatches", format: "headToHead", tieBreaks: ["pointsFor"] } }],
      siteScoring: [],
      lineups: [{ teamId: "a", fromGameweek: 16, starters: TEAM.filter(({ slot }) => slot).map(slotOf), bench: TEAM.filter(({ slot }) => !slot).map(({ playerCode }) => playerCode) }],
      abandonedMatches: [],
      pointsOverrides: [],
      teamOverrides: [],
      ...league,
    },
    {
      gameweek: 17,
      deadlineStars: [{ teamId: "a", players: TEAM.map(({ playerCode, positions }) => ({ playerCode, positions })), bench: [] }],
      matches: [{ code: MATCH }, { code: SECOND_MATCH }],
      records: TEAM.flatMap(({ playerCode, stats, second }) => [recordOf(MATCH, playerCode, stats), ...(second ? [recordOf(SECOND_MATCH, playerCode, second)] : [])]),
      finalScores: [{ teamId: "a", points: saved, fixtureCodes: [MATCH, SECOND_MATCH] }],
      start: { firstKickoff: FIRST_KICKOFF, finalAt: FINAL_AT },
      ...week,
    },
  ];
}

test("a gameweek worked out by hand is right, and a point out is wrong, with each man's points", () => {
  expect(BY_HAND).toBe(54);
  expect(checkGameweek(...world()).wrong).toEqual([]);
  const { wrong: [team] } = checkGameweek(...world({ saved: BY_HAND + 1 }));
  expect(team).toMatchObject({ name: "Team A", saved: 55, total: 54 });
  expect(team.men.map(({ points }) => points)).toEqual([7, 4, 12, 1, 1, 7, -1, 3, 4, 10, 6]);
  expect(team.men.filter(({ cameOn }) => cameOn).map(({ playerCode }) => playerCode)).toEqual([14]);
});

test("S05.7 an abandoned match never happened, so its men are subbed and score nothing", () => {
  const [league, week] = world({ league: { abandonedMatches: [{ fixtureCode: MATCH }] } });
  const { worked: [team] } = checkGameweek(league, week);
  expect(team.total).toBe(6);
});

test("S22.13 S22.19 a classic league scores each man by his line, from classic's own set", () => {
  const lineOf = { GK: "GK", FB: "DEF", CB: "DEF", CM: "CM", W: "AM", WM: "AM", ST: "FWD" };
  const [league, week] = world();
  league.leagueRules[0].rules.classic = true;
  week.deadlineStars[0].players = TEAM.map(({ playerCode, positions }) => ({ playerCode, positions, line: lineOf[positions[0]] }));
  // The keeper's 4 saves are 2, a defender's goal 5, a midfielder's clean sheet 2, and the centre-back
  // with a hat-trick (2 + 15) is now the first sub who can come on.
  expect(checkGameweek(league, week).worked[0].men.map(({ points }) => points)).toEqual([8, 4, 11, 1, 1, 7, -1, 4, 17, 10, 6]);
});

test("the commissioner's points for a man's match, and for a team, are what count", () => {
  const forMan = world({ league: { pointsOverrides: [{ fixtureCode: MATCH, playerCode: STRIKER, points: 1 }] } });
  expect(checkGameweek(...forMan).worked[0].total).toBe(BY_HAND - 9);
  const forTeam = world({ saved: 20, league: { teamOverrides: [{ gameweek: 17, teamId: "a", points: 20 }] } });
  expect(checkGameweek(...forTeam).wrong).toEqual([]);
});

test("a missing score, a squad never kept and matches left out are each named", () => {
  expect(checkGameweek(...world({ week: { finalScores: [] } })).unknown).toEqual([{ name: "Team A", why: "no score saved" }]);
  expect(checkGameweek(...world({ week: { deadlineStars: [] } })).unknown).toEqual([{ name: "Team A", why: "its squad wasn't kept at the deadline" }]);
  expect(checkGameweek(...world({ week: { matches: [{ code: MATCH }] } })).faults).toEqual(["it was scored from 2 matches, and it has 1"]);
  expect(checkGameweek(...world({ week: { fixtures: [{ team: "a", opponent: "a" }] } })).faults).toHaveLength(1);
});

test("a team with no lineup scores 0", () => {
  expect(checkGameweek(...world({ saved: 0, league: { lineups: [] } })).wrong).toEqual([]);
  expect(checkGameweek(...world({ saved: 3, league: { lineups: [] } })).wrong).toHaveLength(1);
});

test("a rule counts from the gameweek it was saved for", () => {
  const rows = [
    { _creationTime: 1, fromGameweek: 1, rules: { doubleGameweek: "bothMatches", tieBreaks: ["pointsFor"] } },
    { _creationTime: 2, fromGameweek: 18, changes: { doubleGameweek: "bestMatch" } },
  ];
  expect(rulesIn(rows, 17).doubleGameweek).toBe("bothMatches");
  expect(rulesIn(rows, 18)).toEqual({ doubleGameweek: "bestMatch", tieBreaks: ["pointsFor"] });
});

test("S14.18 S14.39 S14.41 a patch counts from the site's deadline, a fix until the gameweek is final", () => {
  const start = { firstKickoff: FIRST_KICKOFF, finalAt: FINAL_AT };
  const version = (kind, takesEffectAt) => setIn([{ kind, takesEffectAt, scoring: "new" }], start);
  const deadline = FIRST_KICKOFF - HOUR / 4;
  expect(setIn([], start)).toBe(FIRST_SET);
  expect(version("patch", deadline)).toBe("new");
  expect(version("patch", deadline + 1)).toBe(FIRST_SET);
  expect(version("fix", FINAL_AT)).toBe("new");
  expect(version("fix", FINAL_AT + 1)).toBe(FIRST_SET);
});

test("S09.4 the table: three for a win, one for a draw, a team with no opponent playing the league's average", () => {
  const league = { teams: ["a", "b", "c"].map((_id) => ({ _id, name: `Team ${_id.toUpperCase()}` })), leagueRules: world()[0].leagueRules };
  const weeks = [
    { gameweek: 1, fixtures: [{ team: "a", opponent: "b" }, { team: "c", opponent: "leagueAverage" }] },
    { gameweek: 2, fixtures: [{ team: "b", opponent: "c" }, { team: "a", opponent: "leagueAverage" }] },
  ];
  const totals = [{ a: 50, b: 40, c: 45 }, { a: 30, b: 40, c: 40 }];
  const checked = weeks.map(({ gameweek }, at) => ({ gameweek, totals: new Map(Object.entries(totals[at])) }));
  // Gameweek 1: A beat B, and C's 45 drew with the average of 45. Gameweek 2: B and C drew, and A's 30 lost to 36.7.
  expect(tableAfter(league, weeks, checked).map(({ place, name, points }) => [place, name, points])).toEqual([[1, "Team A", 3], [2, "Team C", 2], [3, "Team B", 1]]);
});
