import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { ANNS_TEAM, annsScoredGame, GAMEWEEK, HULL_KEEPER, HULL_SCORER, lineupOf, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { MIDFIELD_GOAL } from "../../support/convex/gameweekScoresFixes.harness";
import { ADMIN, actingAs, ANN } from "../../support/convex/leagues.harness";
import { holdLines, manOf, matchAs, notYetBegun, pointsOnCard, scorerFreeLeague, scorerWithNoPosition, storedLine } from "../../support/convex/matchPage.harness";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { setLines } from "../../support/convex/footballRows.harness";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { CENTRE_BACK, played } from "../../support/convex/positionStarts.harness";

// The match page's men in no lineup at the deadline (#771; spec/10, The match page): a free agent,
// or one picked up after it, shows no team and the points his player card opens on (spec/12), his
// base points at the first of his positions, counted for no team.

/** Every man either lineup on Ann's matchup names. */
async function lineupMen(league: ScoresLeague): Promise<number[]> {
  const game = await annsScoredGame(league);
  return [game.team, game.opponent].flatMap((side) => [...lineupOf(side).starters, ...lineupOf(side).bench]).map((slot) => slot.playerCode);
}

// "I need to stress that players who don't have a team still have their scores show. Just because
// they aren't a team doesn't mean they don't get points" (Craig, 31 Oct 2026; #771).
test("a free agent shows no team and the points his card opens on, counted for no team", async () => {
  const league = await scorerFreeLeague();
  const page = (await matchAs(league, ANN))!;
  const card = await pointsOnCard(league, HULL_SCORER);
  expect(card.position).toBe(card.opening);
  expect(card.total).toEqual(expect.any(Number));
  expect(manOf(page.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, points: card.total, counts: false });
  // Display only: no lineup holds him, so no team's points include his.
  expect(await lineupMen(league)).not.toContain(HULL_SCORER);
});

test("S10.22 a man up for bids says so in place of a team, and one a lineup held at the deadline keeps its team", async () => {
  const league = await scorerFreeLeague();
  const scorer = async () => manOf((await matchAs(league, ANN))!.men, HULL_SCORER);
  expect(await scorer()).toMatchObject({ ownerTeamName: null, onWaivers: false });

  const release = (playerCode: number) => league.t.run((ctx) => ctx.db.insert("waiverPlayers", { leagueId: league.leagueId, playerCode, claimableFrom: Date.now() }));
  await release(HULL_SCORER);
  await release(HULL_KEEPER);
  expect(await scorer()).toMatchObject({ ownerTeamName: null, onWaivers: true, counts: false });
  expect(manOf((await matchAs(league, ANN))!.men, HULL_KEEPER)).toMatchObject({ ownerTeamName: ANNS_TEAM, onWaivers: false });
});

test("a man picked up after the deadline shows no team and the points his card opens on, and every team's points stay as they were", async () => {
  const league = await scorerFreeLeague();
  const table = await readTable(league);
  const game = await annsScoredGame(league);
  await (await actingAs(league.t, ADMIN)).mutation(api.squads.squads.assign, { leagueId: league.leagueId, playerCode: HULL_SCORER, teamId: league.bobsTeam });
  const page = (await matchAs(league, ANN))!;
  const card = await pointsOnCard(league, HULL_SCORER);
  expect(card.position).toBe(card.opening);
  expect(card.total).toEqual(expect.any(Number));
  expect(manOf(page.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, points: card.total, counts: false });
  expect(await readTable(league)).toEqual(table);
  expect(await annsScoredGame(league)).toEqual(game);
});

test("a free agent's points are the league's override of them where it holds one, as on his card", async () => {
  const league = await scorerFreeLeague();
  const OVERRIDE = 17;
  await league.t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GAMEWEEK, fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, points: OVERRIDE, reason: "", by: ADMIN, at: 0 }),
  );
  expect((await pointsOnCard(league, HULL_SCORER)).total).toBe(OVERRIDE);
  expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, points: OVERRIDE, counts: false });
});

// "for every player, owned or not" (spec/10, The commentary; Craig, 31 Oct 2026; #835).
test("a free agent's goal on the match page is priced at his base points, where his card opens", async () => {
  const league = await scorerFreeLeague();
  const goal = storedLine(1, "64' GOAL Scorer", 64, "goal", [HULL_SCORER]);
  await holdLines(league, [goal]);
  const card = await pointsOnCard(league, HULL_SCORER);
  // His card opens at a midfield position, where the first set gives a goal 5.
  expect(card.opening).toBe("CM");
  const { commentary } = (await matchAs(league, ANN))!;
  expect(commentary).toEqual({ kind: "read", lines: [{ key: `${HULL_EVERTON}:1`, text: goal.text, points: `+${MIDFIELD_GOAL}` }], delayed: false });
});

test("S22.19 in a classic league a free agent's points and goal are priced by his line's row of classic's set, before and after the gameweek begins", async () => {
  const league = await scorerFreeLeague(true);
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "FWD"]])));
  const goal = storedLine(1, "64' GOAL Scorer", 64, "goal", [HULL_SCORER]);
  await holdLines(league, [goal]);
  const record = mergedHullEverton().find(({ playerCode }) => playerCode === HULL_SCORER)!.stats;
  const asForward = scoreMatch(record, CLASSIC_SCORING, "FWD").total;

  const page = (await matchAs(league, ANN))!;
  expect(manOf(page.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, points: asForward, counts: false });
  // A goal is 4 to a forward in classic's set (`S22.13`).
  expect(page.commentary).toEqual({ kind: "read", lines: [{ key: `${HULL_EVERTON}:1`, text: goal.text, points: "+4" }], delayed: false });
  await notYetBegun(league);
  expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER)).toMatchObject({ points: asForward });
});

// #1533; spec/10, The match page: "Every player shows his live points".
test("before the league's gameweek begins, a free agent shows the points his card opens on, as an owned man does", async () => {
  const league = await scorerFreeLeague();
  await notYetBegun(league);
  const { total } = await pointsOnCard(league, HULL_SCORER);
  expect(total).toEqual(expect.any(Number));
  expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, points: total, counts: false });
});

// #4306: a man with no position is priced where his starts put him most, as his card prices him
// (spec/19 `S19.6`), so the two agree (spec/10 `S10.22`), while his Position still reads as none.
describe("a free agent with no position", () => {
  test("S10.22, S19.6: two starts at centre back price him there on the match page, as on his card", async () => {
    const league = await scorerFreeLeague();
    await scorerWithNoPosition(league, played(CENTRE_BACK, CENTRE_BACK));
    const card = await pointsOnCard(league, HULL_SCORER);
    expect(card.position).toBe("CB");
    expect(card.total).toEqual(expect.any(Number));
    expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER)).toMatchObject({ ownerTeamName: null, position: null, points: card.total, counts: false });
  });

  test("S10.22, S19.6: with no start to place him, the match page and his card both read a dash", async () => {
    const league = await scorerFreeLeague();
    await scorerWithNoPosition(league, []);
    const card = (await (await actingAs(league.t, ANN)).query(api.playerCard.playerCard.card, { leagueId: league.leagueId, playerCode: HULL_SCORER, now: Date.now() }))!;
    expect(card.matches.find(({ fixtureCode }) => fixtureCode === HULL_EVERTON)!.points.every(({ total }) => total === null)).toBe(true);
    expect(manOf((await matchAs(league, ANN))!.men, HULL_SCORER)).toMatchObject({ points: null });
  });
});
