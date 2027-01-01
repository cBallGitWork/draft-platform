import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_KEEPER, HULL_SCORER, HULL_STARTERS, HULL_STRIKER, leavesAnnsSquad, scoresLeague, slotOf, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch } from "../../support/convex/gameweekScoresMatch.harness";
import { BELLOUMI } from "../../support/convex/teamPoints.harness";

// The matchup names each side's formation by its preset until the manager edits it (spec/10, The
// matchup, as a live match: "preset until its edited, then we name it"; #878). Ann's Hull stand in
// a 5-4-1, Bob's Everton in a 4-5-1. A shape that is none of the presets, edited or made by an
// auto-sub, is null, which the screen calls Custom. Once auto-subs are made it is the men on the pitch
// who are named, never the line-up as it locked (S10.31).

/** Moves Ann's lone striker from attack's centre to its left-centre cell: no preset's shape. */
const annEditsHerShape = ({ t, leagueId, annsTeam }: ScoresLeague) =>
  t.run(async (ctx) => {
    const row = (await ctx.db
      .query("lineups")
      .withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", annsTeam))
      .unique())!;
    const starters = row.starters.map((starter) => (starter.playerCode === HULL_STRIKER ? { ...starter, lane: "leftCentre" as const } : starter));
    await ctx.db.patch("lineups", row._id, { starters });
  });

test("each side's formation is the name of the preset its lineup stands in", async () => {
  const game = await annsScoredGame(await scoresLeague(), GAMEWEEK);

  expect(game.team).toMatchObject({ formation: "5-4-1" });
  expect(game.opponent).toMatchObject({ formation: "4-5-1" });
});

test("a side its manager has edited off every preset has no formation name yet", async () => {
  const league = await scoresLeague();
  await annEditsHerShape(league);
  const game = await annsScoredGame(league, GAMEWEEK);

  expect(game.team).toMatchObject({ formation: null });
  expect(game.opponent).toMatchObject({ formation: "4-5-1" });
});

test("a side on the lineup it got after the draft is named by the preset it filled (#637, #836, #1040)", async () => {
  const game = await annsScoredGame(await scoresLeague({ bobSaves: false }), GAMEWEEK);

  expect(game.opponent).toMatchObject({ formation: "4-3-3" });
});

test("a slot left empty by a starter gone from the squad is still the preset's: the manager didn't edit it", async () => {
  const league = await scoresLeague();
  await leavesAnnsSquad(league, HULL_SCORER);
  const game = await annsScoredGame(league, GAMEWEEK);

  expect(game.team).toMatchObject({ formation: "5-4-1" });
});

/** Of Ann's bench only Belloumi, a midfielder, can come on for a man gone. */
const onlyBelloumiCanComeOn = ({ t, annsTeam }: ScoresLeague) =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("lineups").collect()).find(({ teamId }) => teamId === annsTeam)!;
    await ctx.db.patch("lineups", row._id, { bench: [HULL_KEEPER, BELLOUMI] });
  });

/** Ann's left wing back, and the centre back in the middle of her five. */
const HULL_FULL_BACK = HULL_STARTERS.find(({ area, lane }) => area === "defence" && lane === "left")!.playerCode;
const HULL_CENTRE_BACK = HULL_STARTERS.find(({ area, lane }) => area === "defence" && lane === "centre")!.playerCode;

test("S10.31 once a midfielder comes on for a centre back, the side is named by the shape now drawn: 5-4-1 to 4-5-1", async () => {
  const league = await scoresLeague();
  await onlyBelloumiCanComeOn(league);
  await leavesAnnsSquad(league, HULL_CENTRE_BACK);
  await fullTimeRecords(league);
  const live = await annsScoredGame(league, GAMEWEEK);

  expect(slotOf(live.team, BELLOUMI)).toMatchObject({ area: "midfield", autoSub: { kind: "on" } });
  expect(live.team).toMatchObject({ formation: "4-5-1" });
  expect(live.opponent).toMatchObject({ formation: "4-5-1" });

  // The same once the gameweek is final, read back later.
  await lockMatch(league);
  expect((await annsScoredGame(league, GAMEWEEK)).team).toMatchObject({ formation: "4-5-1", provisional: false });
});

test("S10.31 an auto-sub that leaves a shape none of the presets is has no preset's name, never the one it locked in", async () => {
  const league = await scoresLeague();
  await onlyBelloumiCanComeOn(league);
  await leavesAnnsSquad(league, HULL_FULL_BACK);
  await fullTimeRecords(league);

  const { team } = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(team, BELLOUMI)).toMatchObject({ area: "midfield", autoSub: { kind: "on" } });
  expect(team).toMatchObject({ formation: null });
});
