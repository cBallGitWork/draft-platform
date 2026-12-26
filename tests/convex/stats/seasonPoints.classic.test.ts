import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { clockHourOf } from "../../../convex/home/homeAt";
import { inTenths } from "../../../convex/scoring/values";
import { COMMISSIONER, actingAs, ANN } from "../../support/convex/leagues.harness";
import { setLines, insertSeasonPoints } from "../../support/convex/footballRows.harness";
import {
  GW1,
  KICKOFF,
  PALMER,
  RICE,
  RICE_GW1,
  SAKA,
  SAKA_GW1,
  SAKA_GW2,
  at,
  pointsListed,
  refresh,
  seasonPointsLeague,
  type PointsLeague,
} from "../../support/convex/seasonPoints.harness";

// A classic league's season points on its lists (spec/22 `S22.13`, `S22.19`): each man priced with
// classic's own set at his line's row, never the site's set at a position. Saka (W) holds AM, Rice
// (CM, CB) CM and Palmer (CAM) AM, as the admin set them (footballRows' setLines).

let league: PointsLeague;
beforeEach(async () => {
  league = await seasonPointsLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx));
  await refresh(league);
});

// Saka's two matches by spec/22's table: 90 minutes and a goal, then 64 minutes, two goals and an
// assist. Appearance 2 at 60+ minutes, assist 3, a goal 5 at AM and 4 at FWD.
const SAKA_AT_AM = 2 + 5 + (2 + 2 * 5 + 3);
const SAKA_AT_FWD = 2 + 4 + (2 + 2 * 4 + 3);

test("S22.13 S22.19 the players list prices each man with classic's set at his line, not the site's at his position", async () => {
  const listed = await pointsListed(league);
  expect(SAKA_AT_AM).not.toBe(inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W")));
  expect(listed.get(SAKA.playerId)).toBe(SAKA_AT_AM);
  // Rice's goal in 90 minutes at CM, whose row his CB position never reaches.
  expect(at(RICE_GW1, "CB")).not.toBe(2 + 5);
  expect(listed.get(RICE.playerId)).toBe(2 + 5);
  // Palmer's two assists in 90 minutes.
  expect(listed.get(PALMER.playerId)).toBe(2 + 2 * 3);
});

test("S22.19 his line, not his position, picks the row: Saka moved to FWD scores a goal 4", async () => {
  await league.t.run((ctx) => setLines(ctx, new Map([[SAKA.playerId, "FWD"]])));
  expect((await pointsListed(league)).get(SAKA.playerId)).toBe(SAKA_AT_FWD);
});

test("S22.19 the league's override takes his match's place at his line", async () => {
  const OVERRIDDEN = 20;
  await league.t.run(async (ctx) => {
    await ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GW1.gameweek!, fixtureId: GW1.fixtureId, playerId: SAKA.playerId, points: OVERRIDDEN, reason: "The feed was wrong", by: COMMISSIONER, at: KICKOFF });
  });
  expect((await pointsListed(league)).get(SAKA.playerId)).toBe(OVERRIDDEN + (SAKA_AT_AM - (2 + 5)));
});

test("S22.19 before the season's first match is priced, last season's points are read at his line", async () => {
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("playerSeasonPoints").collect()) await ctx.db.delete(row._id);
    await insertSeasonPoints(ctx, 2025, SAKA.playerId, { W: 100 }, { AM: 120, FWD: 90 });
  });
  expect((await pointsListed(league)).get(SAKA.playerId)).toBe(120);
});

test("S22.25 the draft room's last season points, auto-pick's fallback, are read at his line", async () => {
  await league.t.run((ctx) => insertSeasonPoints(ctx, 2025, SAKA.playerId, { W: 100 }, { AM: 120, FWD: 90 }));
  const { players } = await (await actingAs(league.t, ANN)).query(api.draft.draftPlayers.figures, { leagueId: league.leagueId });
  expect(players.find(({ playerId }) => playerId === SAKA.playerId)?.lastSeasonPoints).toBe(120);
});

test("S22.19 the Squad tab shows his season points at his line, as the list does", async () => {
  const squad = await (await actingAs(league.t, ANN)).query(api.squads.teamSquad.ofMyTeam, { leagueId: league.leagueId, hour: clockHourOf(KICKOFF) });
  expect(squad.players.find(({ playerId }) => playerId === SAKA.playerId)?.seasonPoints).toBe(SAKA_AT_AM);
});
