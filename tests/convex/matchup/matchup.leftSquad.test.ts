import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, leavesAnnsSquad, lineupOf, nameOf, readTable, scoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
// Belloumi, Hull's midfielder on at 64 minutes, is second on Ann's bench after Hull's keeper.
import { BELLOUMI } from "../../support/convex/teamPoints.harness";

// The matchup when a starter has left the squad before the deadline (#597; spec/05, Auto-subs: his
// slot "is filled from the bench the same way, as if he hadn't played"). Ann fields Hull; their
// scorer, a midfielder, has left her squad, so Belloumi, the first midfielder on her bench, takes
// his slot, and the matchup says whose slot it was.

test("a sub into a slot left empty by a starter who left the squad shows as on for him, and the totals match the table", async () => {
  const league = await scoresLeague();
  await leavesAnnsSquad(league, HULL_SCORER);
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);
  const slots = [...lineupOf(game.team).starters, ...lineupOf(game.team).bench];
  const scorersName = await nameOf(league, HULL_SCORER);

  expect(slots.find((slot) => slot.playerCode === BELLOUMI)).toMatchObject({ counts: true, area: "midfield", autoSub: { kind: "on", playerName: scorersName } });
  expect(slots.some((slot) => slot.playerCode === HULL_SCORER)).toBe(false);
  const table = await readTable(league);
  expect(table!.gameweeks.find((each) => each.gameweek === GAMEWEEK)!.fixtures[0].points!.team).toBe(game.team.points);
});

test("S05.94 a sub into a slot saved empty, where no man ever stood, came on for nobody by name", async () => {
  const league = await scoresLeague();
  await leavesAnnsSquad(league, HULL_SCORER);
  // The slot as a save holds one nobody stood in (emptySlots.ts `emptySlotCode`).
  await league.t.run(async (ctx) => {
    const row = (await ctx.db.query("lineups").collect()).find(({ teamId }) => teamId === league.annsTeam)!;
    await ctx.db.patch("lineups", row._id, { starters: row.starters.map((starter) => (starter.playerCode === HULL_SCORER ? { ...starter, playerCode: -1 } : starter)), savedGaps: [-1] });
  });
  await fullTimeRecords(league);

  const { team } = await annsScoredGame(league, GAMEWEEK);
  expect(lineupOf(team).bench.find((slot) => slot.playerCode === BELLOUMI)).toMatchObject({ counts: true, area: "midfield", autoSub: { kind: "on", playerName: null } });
});
