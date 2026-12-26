import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL } from "../../support/convex/matchStats.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { api } from "../../../convex/_generated/api";

// Each man's shirt on the matchup's pitch (#1026): his club's colours and the number on it, his
// manager's while the team still holds him (#13), each side's "Auto team" tag (#1207) and its
// manager's display name (S25.12).

/** Ann gives her scorer squad number 10. */
const numbersScorer = ({ t, leagueId }: Awaited<ReturnType<typeof scoresLeague>>) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query("squadPlayers")
      .withIndex("by_leagueId_and_playerId", (q) => q.eq("leagueId", leagueId).eq("playerId", HULL_SCORER))
      .unique();
    await ctx.db.patch("squadPlayers", row!._id, { number: 10 });
  });

test("a man wears his club and his manager's number, and a team with a manager isn't on the auto team", async () => {
  const league = await scoresLeague();
  await numbersScorer(league);
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);

  expect(slotOf(game.team, HULL_SCORER)).toMatchObject({ clubId: HULL, number: 10 });
  expect(game.team).toMatchObject({ autoTeam: false });
  expect(game.opponent).toMatchObject({ autoTeam: false });
});

test("S05.68: a man his manager hasn't numbered wears his club's number, and none where it has given him none", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  const numberNow = async () => slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER)?.number;
  expect(await numberNow()).toBeNull();

  await league.t.run(async (ctx) => {
    const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", HULL_SCORER)).unique();
    await ctx.db.patch("players", player!._id, { clubNumber: 9 });
  });
  expect(await numberNow()).toBe(9);
});

test("a team with no manager shows on the auto team", async () => {
  const league = await scoresLeague();
  await league.t.run((ctx) => ctx.db.patch("teams", league.bobsTeam, { managerEmail: undefined }));
  await fullTimeRecords(league);

  expect((await annsScoredGame(league, GAMEWEEK)).opponent).toMatchObject({ autoTeam: true });
});

test("S25.12: each side carries its manager's display name as he last set it, and none for a team with no manager", async () => {
  const league = await scoresLeague();
  await (await actingAs(league.t, ANN)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
  await league.t.run((ctx) => ctx.db.patch("teams", league.bobsTeam, { managerEmail: undefined }));
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);
  expect([game.team, game.opponent]).toMatchObject([{ managerName: "Gaffer" }, { managerName: null }]);
});
