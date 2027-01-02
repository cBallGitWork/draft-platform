import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { insertGameweekStarts, insertLockedStatus } from "../../support/convex/footballRows.harness";
import { actingAs, ANN, BOB } from "../../support/convex/leagues.harness";
import { cardTotalOf, GW1, GW2, KICKOFF, PALMER, refresh, SAKA, SAKA_GW1, SAKA_GW2, at, seasonPointsLeague, type PointsLeague } from "../../support/convex/seasonPoints.harness";
import { expectRefused } from "../../support/convex/test.harness";

// What a squad's men have scored, beside them on Trades' New offer tab (spec/08 `S08.41`): season
// points as his card adds them up, and his points in each of the last finished gameweeks.

let league: PointsLeague;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  league = await seasonPointsLeague();
  annsTeam = await league.t.run(async (ctx) => {
    for (const { fixtureId } of [GW1, GW2]) await insertLockedStatus(ctx, fixtureId, KICKOFF);
    await insertGameweekStarts(ctx, Math.max(GW1.kickoff, GW2.kickoff));
    // A season with totals is what the last gameweeks are counted in.
    await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2026, playerId: SAKA.playerId, stats: { [MINUTES_STAT]: 154 } });
    const { teamId, leagueId } = (await ctx.db.query("squadPlayers").first())!;
    await ctx.db.insert("squadPlayers", { leagueId, teamId, playerId: PALMER.playerId });
    return teamId;
  });
  await refresh(league);
});

const figuresOf = async (email = ANN, teamId = annsTeam) =>
  (await actingAs(league.t, email)).query(api.trades.squadFigures.ofTeam, { leagueId: league.leagueId, teamId });
const of = async (code: number) => (await figuresOf()).find((his) => his.playerId === code);

test("season points are his card's, and form is his points in each finished gameweek, oldest first", async () => {
  expect(await of(SAKA.playerId)).toEqual({
    playerId: SAKA.playerId,
    seasonPoints: await cardTotalOf(league, SAKA.playerId),
    form: [at(SAKA_GW1, "W"), at(SAKA_GW2, "W")],
  });
});

test("a gameweek he didn't play is — in his form", async () => {
  const { form } = (await of(PALMER.playerId))!;
  expect(form[0]).toBeGreaterThan(0);
  expect(form[1]).toBeNull();
});

test("only the team's own squad is sent", async () => {
  expect((await figuresOf()).map(({ playerId }) => playerId).toSorted()).toEqual([SAKA.playerId, PALMER.playerId].toSorted());
});

test("refuses anyone outside the league, and a team in another one", async () => {
  await expectRefused(figuresOf(BOB), refusals.notInLeague);
  const elsewhere = await league.t.run((ctx) => ctx.db.insert("leagues", { name: "Elsewhere", maxTeams: 8, competition: 8 }));
  const theirs = await league.t.run((ctx) => ctx.db.insert("teams", { leagueId: elsewhere, name: teamNumbered(1), number: 1 }));
  await expectRefused(figuresOf(ANN, theirs), refusals.noTeam);
});
