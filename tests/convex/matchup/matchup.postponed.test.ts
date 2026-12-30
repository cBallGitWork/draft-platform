import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, lockMatch, MOVED_IN, MOVED_IN_CLUBS, rearrangeMovedIn } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL, HULL_EVERTON } from "../../support/convex/matchStats.harness";

// A postponed match with no new date counts as never played (spec/05 S05.4), so the gameweek goes
// final once the rest lock (S05.54): the matchup's status leaves it out too, so a Hull man whose
// other match is over reads as finished on it, not "To play" (#4648).

test("S05.54: Hull's moved match postponed with no date leaves Ann's Hull man finished on Hull v Everton; a date makes him yet to play on it", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null, [HULL, MOVED_IN_CLUBS[0]]);
  await fullTimeRecords(league);
  await lockMatch(league);
  const status = async () => slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER).status;

  expect(await status()).toEqual({ kind: "finished", fixtureCode: HULL_EVERTON });

  await rearrangeMovedIn(league);
  expect(await status()).toMatchObject({ kind: "yetToPlay", fixtureCode: MOVED_IN });
});
