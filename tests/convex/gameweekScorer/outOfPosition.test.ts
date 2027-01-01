import { expect, test } from "vitest";
import { heldCell, type Cell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, HULL_STARTERS, keepDeadline, nameOf, type ScoresLeague, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch } from "../../support/convex/gameweekScoresMatch.harness";
import { holdLines, storedLine } from "../../support/convex/matchPage.harness";
import { centreOf } from "../../support/convex/scoring.example";
import { recordedLineOf } from "../../support/convex/teamPoints.harness";

// The whole way from the lineup to a manager's screen (spec/06 `S06.21`): Hull's goalscorer, in Ann's
// midfield, is a striker by his positions, so he scores as one from the deadline that knew the rule.

const STANDS_AT: Cell = heldCell(HULL_STARTERS.find(({ playerCode }) => playerCode === HULL_SCORER)!);
const pointsAt = (cell: Cell) => scoreMatch(recordedLineOf(HULL_SCORER), FIRST_SCORING, cell).total;

const playsOnly = ({ t }: ScoresLeague, playerCode: number, positions: Position[]) =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").collect()).find((each) => each.code === playerCode)!;
    await ctx.db.patch("playerPositions", row._id, { set: positions });
  });
const scorersSlot = async (league: ScoresLeague) => slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER);

test("S06.21 he scores as his own position with no role, live and final, and his positions moving after the deadline move nothing", async () => {
  const league = await scoresLeague();
  await playsOnly(league, HULL_SCORER, ["ST"]);
  await keepDeadline(league);
  await fullTimeRecords(league);
  expect(await scorersSlot(league)).toMatchObject({ points: pointsAt(centreOf("attack")), role: null });

  await playsOnly(league, HULL_SCORER, ["CM"]);
  await lockMatch(league);
  expect(await scorersSlot(league)).toMatchObject({ points: pointsAt(centreOf("attack")), role: null, provisional: false });
});

test("S06.21 the commentary prices his goal as his own position's, and its full-time line has his points", async () => {
  const league = await scoresLeague();
  await playsOnly(league, HULL_SCORER, ["ST"]);
  await keepDeadline(league);
  await fullTimeRecords(league);
  const scorer = await nameOf(league, HULL_SCORER);
  await holdLines(league, [storedLine(3, "FT HUL 1–2 EVE", 1, "end 14"), storedLine(2, `64' GOAL ${scorer}`, 64, "goal", [HULL_SCORER]), storedLine(1, "KO HUL v EVE", 0, "start")]);
  const { commentary } = await annsScoredGame(league, GAMEWEEK);
  if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
  const goal = scoreMatch({ goals_scored: 1 }, FIRST_SCORING, centreOf("attack")).total;
  expect(commentary.lines[1].points).toBe(`+${goal}`);
  expect(commentary.lines[0].text).toContain(`${scorer} ${pointsAt(centreOf("attack"))}`);
});

test("S06.21 a gameweek whose deadline was kept before the rule stays as it was: by his slot, on his role", async () => {
  const league = await scoresLeague();
  await playsOnly(league, HULL_SCORER, ["ST"]);
  await keepDeadline(league);
  // As a row kept before the rule holds it: no mark.
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("deadlineStars").collect()) await ctx.db.patch("deadlineStars", row._id, { outOfPosition: undefined });
  });
  await fullTimeRecords(league);
  const slot = await scorersSlot(league);
  expect(slot.points).toBe(pointsAt(STANDS_AT));
  expect(slot).toMatchObject({ role: expect.anything() });
});
