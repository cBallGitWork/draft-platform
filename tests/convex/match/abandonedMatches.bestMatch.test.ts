import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { RED_CARDS } from "../../../convex/stats/matchRecords";
import { annsScoredGame, HULL_SCORER, slotOf } from "../../support/convex/gameweekScores.harness";
import { finalRows, lockMatch, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { actingAs, ADMIN } from "../../support/convex/leagues.harness";
import { doubleGameweekLeague } from "../../support/convex/matchPage.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { clockRunsTo } from "../../support/convex/test.harness";

// An abandoned match in a best-match double gameweek (#4429; spec/05 S05.6, S05.7, S05.70; spec/03
// S03.14): Hull v Everton is abandoned, so it never happened, and Ann's scorer's red card in Hull's
// second match is his only match, below zero or not.

/** Sent off after twenty minutes: below zero. */
const SENT_OFF = { minutes: 20, [RED_CARDS]: 1 };

test("S05.6 S03.14 best match: an abandoned match is never his best, so his red card in his other match counts, and the gameweek goes final", async () => {
  const league = await doubleGameweekLeague("bestMatch", SENT_OFF);
  fakeClaude();
  await (await actingAs(league.t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await clockRunsTo(league.t, Date.now());

  const scorer = slotOf((await annsScoredGame(league)).team, HULL_SCORER);
  expect(scorer.points).toBe(-2);

  await lockMatch(league);
  await storeLeague(league);
  expect((await finalRows(league)).length).toBeGreaterThan(0);
});
