import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { siteDeadline } from "../../../convex/scoring/siteVersions";
import { inTenths } from "../../../convex/scoring/values";
import { seasonStartYear, WEEK_MS } from "../../../convex/shared/time";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { COMMISSIONER, actingAs, adminCreatesLeague, ANN } from "../../support/convex/leagues.harness";
import { CHELSEA } from "../../support/convex/footballRows.harness";
import {
  GOALS_AT_9,
  GW1,
  GW2,
  KICKOFF,
  LAST_SEASON,
  PALMER,
  PALMER_GW1,
  RICE,
  RICE_GW1,
  SAKA,
  SAKA_GW1,
  SAKA_GW2,
  at,
  cardTotalOf,
  fixture,
  list,
  pointsListed,
  refresh,
  seasonPointsLeague,
  type PointsLeague,
} from "../../support/convex/seasonPoints.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// Each player's season points on Scouting (#525; spec/19, The players list: "with season points
// under the site's scoring"): his card's matches this season added up in the league, at his main
// position, the league's overrides in (Craig, 1 Nov 2026), owned or not. When they are re-priced
// is seasonPointsQueue.test.ts's.

let league: PointsLeague;
beforeEach(async () => {
  league = await seasonPointsLeague();
});

const cardTotal = (playerId: number) => cardTotalOf(league, playerId);

const overrides = (playerId: number, { fixtureId, gameweek }: { fixtureId: number; gameweek: number | null }, points: number, leagueId = league.leagueId) =>
  league.t.run(async (ctx) => {
    await ctx.db.insert("pointsOverrides", { leagueId, gameweek: gameweek!, fixtureId, playerId, points, reason: "The feed was wrong", by: COMMISSIONER, at: KICKOFF });
  });

const sakaPoints = async () => (await pointsListed(league)).get(SAKA.playerId);

describe("what a player's season points are", () => {
  beforeEach(() => refresh(league));

  test("his card's matches this season added up: not last season's, not one whose record isn't whole", async () => {
    expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W")));
    expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));
  });

  test("a player with more than one position is priced at his main one, where his card opens", async () => {
    expect(at(RICE_GW1, "CB")).not.toBe(at(RICE_GW1, "CM"));
    expect((await pointsListed(league)).get(RICE.playerId)).toBe(at(RICE_GW1, "CB"));
    expect((await pointsListed(league)).get(RICE.playerId)).toBe(await cardTotal(RICE.playerId));
  });

  test("a free agent's show as an owned player's do", async () => {
    expect((await pointsListed(league)).get(PALMER.playerId)).toBe(at(PALMER_GW1, "CAM"));
  });

  test("the league's override takes the match's place; another league's doesn't count", async () => {
    const OVERRIDDEN = 20;
    const otherLeague: Id<"leagues"> = await adminCreatesLeague(league.t);
    await overrides(SAKA.playerId, GW1, OVERRIDDEN);
    await overrides(SAKA.playerId, GW2, 0, otherLeague);

    expect(await sakaPoints()).toBe(inTenths(OVERRIDDEN + at(SAKA_GW2, "W")));
    expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));
  });

  test("an override of last season's match changes nothing", async () => {
    await overrides(SAKA.playerId, LAST_SEASON, 99);
    expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W")));
  });

  test("the list sorts by them, most first", async () => {
    const order = (await list(league, { by: "points", descending: true })).players.map((player) => player.playerId);
    const expected = [...(await pointsListed(league)).entries()].toSorted(([, one], [, other]) => other! - one!).map(([code]) => code);
    expect(order).toEqual(expected);
  });

  test("the two compared show the same figures as the list", async () => {
    const { t, leagueId } = league;
    const compared = await (await actingAs(t, ANN)).query(api.scouting.compare.players, { leagueId, codes: [SAKA.playerId, RICE.playerId], stat: null });
    const listed = await pointsListed(league);
    expect(compared.map((player) => player.seasonPoints)).toEqual([listed.get(SAKA.playerId), listed.get(RICE.playerId)]);
  });

  test("before the new season's first match is priced, the season just played is shown as last season's (#956, S20.40)", async () => {
    const played = await pointsListed(league);
    expect((await list(league)).pointsSeason).toBeNull();
    await league.t.run(async (ctx) => {
      await ctx.db.insert("fixtures", { ...fixture(9, 1), kickoff: KICKOFF + 52 * WEEK_MS });
    });
    expect(await pointsListed(league)).toEqual(played);
    expect((await list(league)).pointsSeason).toBe(seasonStartYear(KICKOFF));
  });
});

describe("a match still live counts nowhere until full time, as on his card (S14.2)", () => {
  const holdLive = ({ fixtureId }: { fixtureId: number }) =>
    league.t.run(async (ctx) => {
      await ctx.db.insert("liveMatchPrints", { fixtureId, prints: [] });
    });
  const fullTime = () =>
    league.t.run(async (ctx) => {
      for (const row of await ctx.db.query("liveMatchPrints").collect()) await ctx.db.delete("liveMatchPrints", row._id);
    });

  test("S14.2: an override of a live match is left out until full time, then counts on Scouting and his card together", async () => {
    await holdLive(GW2);
    await refresh(league);
    await overrides(SAKA.playerId, GW2, 15);
    expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W")));
    expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));

    await fullTime();
    await refresh(league);
    expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W") + 15));
    expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));
  });

  test("S14.2: a refresh or rebuild during a live match leaves its points so far out of the kept sum", async () => {
    await holdLive(GW2);
    await refresh(league);
    expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W")));
    expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));
  });

  test("S14.2: a man whose only match is live has none ('—'), as his card shows none", async () => {
    await holdLive(GW1);
    await refresh(league);
    expect((await pointsListed(league)).get(PALMER.playerId)).toBeNull();
  });
});

test("before any of his matches is priced, a player's are '—' (null)", async () => {
  expect([...(await pointsListed(league)).values()].every((points) => points === null)).toBe(true);
});

test("each match is priced under the site's set in force in its gameweek: a patch from gameweek 2 prices only gameweek 2 by it", async () => {
  await league.t.run((ctx) => holdSiteScoring(ctx, { scoring: structuredClone(GOALS_AT_9), kind: "patch", at: siteDeadline(GW2.kickoff) }));
  await refresh(league);

  expect(at(SAKA_GW2, "W", GOALS_AT_9)).not.toBe(at(SAKA_GW2, "W"));
  expect(await sakaPoints()).toBe(inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W", GOALS_AT_9)));
  expect(await sakaPoints()).toBe(await cardTotal(SAKA.playerId));
});

test("rebuild sets every player's row afresh, however wrong, paging through, and again changes nothing", async () => {
  const { t } = league;
  await t.run(async (ctx) => {
    // More than a page of players with nothing priced, so the rebuild runs on to the next page.
    for (let count = 0; count < PLAYERS_PAGE; count += 1) {
      await ctx.db.insert("players", { playerId: 60_000 + count, name: `P${count}`, fullName: `Player ${count}`, clubId: CHELSEA.clubId });
    }
  });
  await refresh(league);
  const right = await pointsListed(league);
  await t.run(async (ctx) => {
    const rows = await ctx.db.query("playerSeasonPoints").collect();
    await ctx.db.patch("playerSeasonPoints", rows[0]._id, { points: { W: 99, CB: 99, CAM: 99 } });
    await ctx.db.delete("playerSeasonPoints", rows[1]._id);
  });

  for (let run = 0; run < 2; run += 1) {
    await t.mutation(internal.stats.seasonPoints.rebuild, { cursor: null });
    await everyJobRuns(t);
    expect(await pointsListed(league)).toEqual(right);
  }
});
