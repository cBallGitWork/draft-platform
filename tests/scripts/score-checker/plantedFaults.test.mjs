import { describe, expect, test } from "vitest";
import { checkGameweek } from "../../../scripts/score-checker/check.mjs";
import { bySite, randomLeague, rowsOf } from "../../support/scripts/scoreChecker.harness.mjs";

// Would the score checker notice? Each fault below is a mistake a scorer could make: the site's own scorer
// is run with it over random leagues, and the checker must name a team it gave the wrong score.

const LEAGUES = 6;

/** The team with its set's rules changed by `change`, which is handed each. */
const withRules = (change) => (each) => ({ ...each, set: { ...each.set, rules: each.set.rules.flatMap(change) } });
const withTeam = (change) => (each) => ({ ...each, team: { ...each.team, ...change(each.team) } });
const withRecords = (change) => (each) => ({ ...each, records: new Map([...each.records].map(([code, matches]) => [code, matches.map(change)])) });
const inDefence = (values, points) => ({ ...values, byArea: { ...values.byArea, defence: points } });

const FAULTS = {
  "a defender's goal is worth a midfielder's": withRules((rule) => (rule.stat === "goals_scored" ? [{ ...rule, values: inDefence(rule.values, 5) }] : [rule])),
  "a clean sheet counts for a man off before the hour": withRules(({ minMinutes, ...rule }) => [rule]),
  "a goal conceded costs a point each, not one for every two": withRules((rule) =>
    rule.stat === "goals_conceded" ? [{ ...rule, values: inDefence(rule.values, { every: 1, points: -1 }) }] : [rule]),
  "own goals cost nothing": withRules((rule) => (rule.stat === "own_goals" ? [] : [rule])),
  "a second yellow costs the yellow and no red": withRecords((record) => {
    const { second_yellow: second, ...stats } = record.stats;
    return second ? { ...record, stats: { ...stats, yellow_cards: 2, red_cards: 0 } } : record;
  }),
  "roles score nothing": (each) => ({ ...each, set: { ...each.set, roles: [] } }),
  "team instructions score nothing": withTeam(() => ({ instructions: [] })),
  "two at the back isn't repriced": withTeam(() => ({ backLine: null })),
  "a man out of position scores by his slot": (each) => ({ ...each, outOfPosition: false }),
  "nobody comes on": withTeam(() => ({ bench: [] })),
  "the bench comes on in the wrong order": withTeam(({ bench }) => ({ bench: bench.toReversed() })),
  "a sub may break the league's limits": withTeam(({ limits }) => ({
    limits: Object.fromEntries(Object.entries(limits).map(([area, limit]) => [area, { ...limit, minimum: 0, maximum: area === "goalkeeper" ? 1 : 10 }])),
  })),
  "a sub's stars don't pick his role": withTeam(() => ({ stars: new Map() })),
  "only the better match of a double counts": (each) => ({ ...each, doubleGameweek: "bestMatch" }),
  "a double's second match is missed": (each) => ({ ...each, records: new Map([...each.records].map(([code, matches]) => [code, matches.slice(0, 1)])) }),
  "a man who left the squad still scores": withTeam(({ slots, men }) => ({ men: new Map([...men, ...slots.filter(({ playerCode }) => !men.has(playerCode)).map(({ playerCode }) => [playerCode, { positions: ["CB"] }])]) })),
};

const flagged = (fault) => {
  const teams = Array.from({ length: LEAGUES }, (_, seed) => randomLeague(`fault ${seed}`));
  return teams.reduce((sum, each) => {
    const { league, week } = rowsOf(each, (team) => bySite(fault(team)).total);
    return sum + checkGameweek(league, week).wrong.length;
  }, 0);
};

describe("a mistake planted in the site's scorer is caught:", () => {
  test.each(Object.entries(FAULTS))("%s", (_, fault) => {
    expect(flagged(fault)).toBeGreaterThan(0);
  });
  test("and with none planted, nothing is", () => {
    expect(flagged((each) => each)).toBe(0);
  });
});
