import { expect, test } from "vitest";
import { everyJobRuns } from "../../support/convex/test.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { HULL, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { EVERTON_POINTS, GAMEWEEK, HULL_POINTS, scoresLeague } from "../../support/convex/gameweekScores.harness";
import {
  annsTableRow,
  fullTimeRecords,
  holdMovedIn,
  lockMatch,
  lockMovedIn,
  MOVED_IN,
  MOVED_IN_CLUBS,
  rearrangeMovedIn,
  storedCodes,
  storedTotals,
  storeLeague,
  writeOverAnns,
  WRITTEN_OVER,
} from "../../support/convex/gameweekScoresMatch.harness";

// A postponed match held in a gameweek with no new date counts as never played (spec/05 S05.4), so
// the gameweek is stored once the rest lock, and reopens if the match is rearranged into it (S05.54).

test("a postponed match with no new date never holds its gameweek open: final once the rest lock, reopened if rearranged into it (#2040)", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  await lockMatch(league);

  expect(await annsTableRow(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);

  // Given a date inside the gameweek, it counts: not final, so worked out live, until it locks.
  await writeOverAnns(league);
  await rearrangeMovedIn(league);
  expect(await annsTableRow(league)).toMatchObject({ points: HULL_POINTS });
  expect(await storeLeague(league)).toEqual([]);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON, MOVED_IN].toSorted(), [HULL_EVERTON, MOVED_IN].toSorted()]);
});

test("S05.54: Hull's later match, moved into the gameweek and postponed with no date, never holds it open, Ann's Hull men counting; a date reopens it (#4421)", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null, [HULL, MOVED_IN_CLUBS[0]]);
  await fullTimeRecords(league);
  await lockMatch(league);

  expect(await annsTableRow(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);

  // Given a date inside the gameweek, Ann's Hull men wait on it: worked out live until it locks.
  await rearrangeMovedIn(league);
  expect(await annsTableRow(league)).toMatchObject({ provisional: true });
  expect(await storeLeague(league)).toEqual([]);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON, MOVED_IN].toSorted(), [HULL_EVERTON, MOVED_IN].toSorted()]);
});

test("S07.14: a reopened gameweek's saved total is replaced, and the table shows the new one as final", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  // The saved total differs from what the matches now work out to.
  await writeOverAnns(league);
  expect(await annsTableRow(league)).toMatchObject({ points: WRITTEN_OVER, provisional: false });

  await rearrangeMovedIn(league);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect((await storedTotals(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
  expect(await annsTableRow(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
});

test("the last dated match's lock asks every league to store, a postponed one left out (#2040)", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  fakeClaude();
  await lockMatch(league);
  await everyJobRuns(league.t);

  expect((await storedTotals(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
});
