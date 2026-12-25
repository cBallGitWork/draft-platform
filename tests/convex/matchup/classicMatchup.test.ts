import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, HULL_STARTERS, keepDeadline, lineupOf, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { setLines } from "../../support/convex/footballRows.harness";

// A classic league's matchup (spec/22 S22.8, S22.22): each man at the line he held at the league's
// deadline, with no role, and no formation for either side.

test("S22.22 each starter carries his line at the deadline and no role, and neither side a formation", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "AM"]])));
  await keepDeadline(league);
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "FWD"]])));

  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER)).toMatchObject({ line: "AM", area: "attackingMidfield", role: null });
  const { starters } = lineupOf(game.team);
  expect(starters).toHaveLength(HULL_STARTERS.length);
  expect(starters.filter(({ role }) => role !== null)).toEqual([]);
  for (const side of [game.team, game.opponent]) expect(side).toMatchObject({ formation: null });
});

test("a league that isn't classic sends no line", async () => {
  const game = await annsScoredGame(await scoresLeague(), GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER)).not.toHaveProperty("line");
});
