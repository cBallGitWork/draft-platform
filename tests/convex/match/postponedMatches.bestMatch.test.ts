import { expect, test } from "vitest";
import { RED_CARDS } from "../../../convex/stats/matchRecords";
import { annsScoredGame, HULL_SCORER, slotOf } from "../../support/convex/gameweekScores.harness";
import { finalRows, lockMatch, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { doubleGameweekLeague } from "../../support/convex/matchPage.harness";
import { HULL_EVERTON, SECOND_MATCH } from "../../support/convex/matchStats.harness";
import type { ScoresLeague } from "../../support/convex/gameweekScores.harness";

// A postponed match in a best-match double gameweek (#4575; spec/05 S05.4; spec/03 S03.14): Hull v
// Everton is postponed with no new date, so it counts as never played, and Ann's scorer's red card
// in Hull's second match is his only match, below zero or not.

/** Sent off after twenty minutes: below zero. */
const SENT_OFF = { minutes: 20, [RED_CARDS]: 1 };

/** Hull v Everton put off with no new date, as the football sync holds it. */
const postponeHullEverton = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    const held = (await ctx.db.query("fixtures").collect()).find((fixture) => fixture.code === HULL_EVERTON)!;
    await ctx.db.patch("fixtures", held._id, { kickoff: null });
  });

test("S05.4 S03.14 best match: a postponed match is never his best, so his red card in his other match counts, and the gameweek goes final", async () => {
  const league = await doubleGameweekLeague("bestMatch", SENT_OFF);
  await postponeHullEverton(league);

  const scorer = slotOf((await annsScoredGame(league)).team, HULL_SCORER);
  expect(scorer.points).toBe(-2);
  // The postponed one is greyed as never played, never as the lower of a best-match double (#4631).
  expect(scorer.breakdown.find((match) => match.fixtureCode === HULL_EVERTON)).toMatchObject({ counted: false, neverPlayed: true });
  expect(scorer.breakdown.find((match) => match.fixtureCode === SECOND_MATCH)).toMatchObject({ counted: true });

  await lockMatch(league);
  await storeLeague(league);
  expect((await finalRows(league)).length).toBeGreaterThan(0);
});

test("S03.14 best match: the lower of two played matches is not counted, and not marked never played", async () => {
  const league = await doubleGameweekLeague("bestMatch", SENT_OFF);

  const [first, second] = slotOf((await annsScoredGame(league)).team, HULL_SCORER).breakdown;
  expect(first).toMatchObject({ fixtureCode: HULL_EVERTON, counted: true });
  expect(second).toMatchObject({ fixtureCode: SECOND_MATCH, counted: false });
  expect(second.neverPlayed).toBeUndefined();
});
