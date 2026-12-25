import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, leavesAnnsSquad, scoresLeague, slotOf, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";

// A player's Last GW block on My team (spec/12 `S12.44`): his last gameweek's lines as the
// matchup's breakdown has them, from the same scorer.

const lastGameweekOf = async ({ t, leagueId }: ScoresLeague, playerCode: number) =>
  (await actingAs(t, ANN)).query(api.matchup.lastGameweek.ofPlayer, { leagueId, playerCode });

test("S12.44: his Last GW block is his last gameweek's breakdown, line for line the matchup's", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);

  const read = await lastGameweekOf(league, HULL_SCORER);
  const game = await annsScoredGame(league, GAMEWEEK);
  expect(read).toEqual({ kind: "scored", gameweek: GAMEWEEK, version: game.version, breakdown: slotOf(game.team, HULL_SCORER).breakdown });
});

test("S12.44: a player in none of the last gameweek's lineup gets no lines, only the gameweek", async () => {
  const league = await scoresLeague();
  await leavesAnnsSquad(league, HULL_SCORER);
  await fullTimeRecords(league);

  expect(await lastGameweekOf(league, HULL_SCORER)).toEqual({ kind: "notInLineup", gameweek: GAMEWEEK });
});
