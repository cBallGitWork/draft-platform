import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Position } from "../../../convex/positions/positionTables";
import { CLASSIC_SET_NAME } from "../../../convex/scoring/scoredUnder";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { SAVES } from "../../../convex/scoring/statKeys";
import type { Line } from "../../../convex/shared/lineNames";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { GOAL_AND_ASSIST } from "../../support/convex/scoring.example";
import { holdExampleScoring } from "../../support/convex/siteScoring.harness";
import { ARSENAL, COVENTRY, completeRecord, insertClubs, insertPlayers, setLines } from "../../support/convex/footballRows.harness";

// A player's card in a classic league (spec/22, Scoring): his base points come from classic's own
// set at his line's row, once, never the site's set at each of his positions.

const WINGER = { playerId: 1001, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL.clubId, positions: ["W", "ST"] as Position[] };
const NOW = Date.parse("2026-09-01T12:00:00Z");
const ARS_COV = { fixtureId: 1, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: COVENTRY.clubId, kickoff: Date.parse("2026-08-22T14:00:00Z") };

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN], classic: true }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, COVENTRY]);
    await insertPlayers(ctx, [WINGER]);
    await ctx.db.insert("fixtures", ARS_COV);
    await holdExampleScoring(ctx);
    await ctx.db.insert("playerMatchStats", completeRecord(WINGER.playerId, ARS_COV.fixtureId, GOAL_AND_ASSIST));
  });
});

const cardWithLine = async (line: Line) => {
  await t.run((ctx) => setLines(ctx, new Map([[WINGER.playerId, line]])));
  return (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: WINGER.playerId, now: NOW });
};

test("S22.19 his card prices each match once, by his line's row of classic's set, with no switch between his positions", async () => {
  const card = (await cardWithLine("AM"))!;

  expect(card.pricedAt).toEqual([]);
  expect(card.matches[0].points).toEqual([expect.objectContaining({ position: null, total: scoreMatch(GOAL_AND_ASSIST, CLASSIC_SCORING, "AM").total })]);
});

test("S22.13 his card's matches say classic's own set scored them, never the site version held", async () => {
  const card = (await cardWithLine("AM"))!;

  expect(card.matches.map((match) => match.version)).toEqual([CLASSIC_SET_NAME]);
});

test("S22.13 a goal is worth a forward less than an attacking midfielder, so his line sets what his card shows", async () => {
  const asAm = (await cardWithLine("AM"))!.matches[0].points[0].total!;
  const asFwd = (await cardWithLine("FWD"))!.matches[0].points[0].total!;

  expect(asAm - asFwd).toBe(1);
});

test("S22.13 the game log's columns are classic's set's, each scoring at his line: saves at none but a goalkeeper's", async () => {
  const saves = (card: Awaited<ReturnType<typeof cardWithLine>>) => card!.categories.find(({ stat }) => stat === SAVES)!.scoresAt;

  expect(saves(await cardWithLine("AM"))).toEqual([false]);
  expect(saves(await cardWithLine("GK"))).toEqual([true]);
});
