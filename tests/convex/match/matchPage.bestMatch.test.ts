import { expect, test } from "vitest";
import { HULL_SCORER } from "../../support/convex/gameweekScores.harness";
import { ANN } from "../../support/convex/leagues.harness";
import { doubleGameweekLeague, manOf, matchAs } from "../../support/convex/matchPage.harness";
import { SECOND_MATCH } from "../../support/convex/matchStats.harness";

// The match page in a double gameweek (#4166; spec/03, Double gameweeks, S03.14;
// SPEC.md: "only his higher-scoring match counts"): Ann's scorer scores in Hull v Everton and plays
// Hull's second match quietly. Under best match only Hull v Everton counts, so the second's page
// greys his points, as the matchup does.

/** Thirty minutes and nothing else: fewer points than his goal in Hull v Everton. */
const QUIET = { minutes: 30 };

test("S03.14 best match: his lower match's page shows his points as not counting, his higher match's as counting", async () => {
  const league = await doubleGameweekLeague("bestMatch", QUIET);
  const higher = manOf((await matchAs(league, ANN))!.men, HULL_SCORER);
  const lower = manOf((await matchAs(league, ANN, SECOND_MATCH))!.men, HULL_SCORER);
  expect(lower.points!).toBeLessThan(higher.points!);
  expect(higher.counts).toBe(true);
  expect(lower.counts).toBe(false);
});

test("S03.14 both matches count: both his matches' pages show his points as counting", async () => {
  const league = await doubleGameweekLeague("bothMatches", QUIET);
  expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER).counts).toBe(true);
  expect(manOf((await matchAs(league, ANN, SECOND_MATCH))!.men, HULL_SCORER).counts).toBe(true);
});
