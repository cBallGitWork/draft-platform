import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { scoutingPlayerById } from "../../../convex/scouting/scoutingPlayers";
import { inTenths } from "../../../convex/scoring/values";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { PLAYER_RECORDS_MOST, PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { newestSeasonWithTotals, playerSeasonTotals, seasonTotals } from "../../../convex/stats/seasonStats";
import { addStats } from "../../../convex/stats/statTotals";
import { completeRecord, GONE, PL_GAMEWEEKS, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { at, cardTotalOf, LAST_SEASON, pointsListed, refresh, SAKA, SAKA_GW1, SAKA_GW2, seasonPointsLeague, type PointsLeague } from "../../support/convex/seasonPoints.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { everyJobRuns, MADE_UP_CODES } from "../../support/convex/test.harness";

// A player's match records, season totals and season points are kept a competition and a season
// apart (S20.42): each read takes one season's records and no more, and another competition's rows
// never reach a Premier League figure.

let league: PointsLeague;
beforeEach(async () => {
  league = await seasonPointsLeague();
});

const EARLIER_SEASONS = 5;
const THIS_SEASON_TOTALS = addStats(SAKA_GW1, SAKA_GW2);
const THIS_SEASON_POINTS = inTenths(at(SAKA_GW1, "W") + at(SAKA_GW2, "W"));

const rebuildTotals = async (season?: number) => {
  await league.t.mutation(internal.stats.seasonStats.rebuild, { cursor: null, season });
  await everyJobRuns(league.t);
};
const sakaTotals = (season = TESTS_SEASON) => league.t.run((ctx) => playerSeasonTotals(ctx, season, SAKA.playerId));
const sakaPoints = async () => (await pointsListed(league)).get(SAKA.playerId);

/** Saka's whole records of the five seasons before this one, in matches not held, so reading any
 *  one of them for this season's figures throws, as would reading them all past the cap. */
const holdEarlierSeasons = () =>
  league.t.run(async (ctx) => {
    for (let index = 0; index < EARLIER_SEASONS * PL_GAMEWEEKS; index += 1) {
      const season = TESTS_SEASON - 1 - Math.floor(index / PL_GAMEWEEKS);
      await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, MADE_UP_CODES + index, { minutes: 90, goals_scored: 1 }, { season }));
    }
  });

test("S20.42: a man with six seasons held costs one season's read: his card, totals and points are this season's matches added up", async () => {
  await holdEarlierSeasons();
  expect(EARLIER_SEASONS * PL_GAMEWEEKS).toBeGreaterThan(PLAYER_RECORDS_MOST);

  await rebuildTotals();
  await refresh(league);

  expect(await sakaTotals()).toEqual(THIS_SEASON_TOTALS);
  expect(await sakaPoints()).toBe(THIS_SEASON_POINTS);
  expect(await cardTotalOf(league, SAKA.playerId)).toBe(THIS_SEASON_POINTS);
});

test("S20.42: a man's totals and points in two competitions in one season are kept apart, and the Premier League's are the only ones shown", async () => {
  // Another competition's rows for him this season, and next season's, newer than any of the Premier League's.
  const theirs = [TESTS_SEASON, TESTS_SEASON + 1];
  await league.t.run(async (ctx) => {
    for (const season of theirs) {
      const his = { competition: SCOTTISH, season, playerId: SAKA.playerId };
      await ctx.db.insert("playerMatchStats", { ...completeRecord(SAKA.playerId, MADE_UP_CODES + season, { goals_scored: 50 }), competition: SCOTTISH, season });
      await ctx.db.insert("playerSeasonStats", { ...his, stats: { goals_scored: 50 } });
      await ctx.db.insert("playerSeasonPoints", { ...his, points: { W: 200 } });
    }
  });
  const theirRows = () =>
    league.t.run(async (ctx) => {
      const rows: Doc<"playerSeasonStats" | "playerSeasonPoints">[] = [...(await ctx.db.query("playerSeasonStats").collect()), ...(await ctx.db.query("playerSeasonPoints").collect())];
      return rows.filter(({ competition }) => competition !== PREMIER_LEAGUE);
    });
  const before = await theirRows();
  expect(before).toHaveLength(theirs.length * 2);

  await rebuildTotals();
  await refresh(league);

  expect(await sakaTotals()).toEqual(THIS_SEASON_TOTALS);
  expect((await league.t.run(async (ctx) => [...(await seasonTotals(ctx, TESTS_SEASON))])).find(([code]) => code === SAKA.playerId)?.[1]).toEqual(THIS_SEASON_TOTALS);
  expect(await league.t.run((ctx) => newestSeasonWithTotals(ctx))).toBe(TESTS_SEASON);
  expect((await league.t.run((ctx) => scoutingPlayerById(ctx, SAKA.playerId)))?.totals).toEqual({ season: TESTS_SEASON, stats: THIS_SEASON_TOTALS });
  expect(await sakaPoints()).toBe(THIS_SEASON_POINTS);
  expect(await theirRows()).toEqual(before);
});

test("S20.42: another competition's points alone are not the Premier League season begun", async () => {
  await league.t.run((ctx) => ctx.db.insert("playerSeasonPoints", { competition: SCOTTISH, season: TESTS_SEASON, playerId: SAKA.playerId, points: { W: 200 } }));
  expect(await sakaPoints()).toBeNull();
});

test("a rebuild asked for an earlier season sets that season's totals, page after page, and leaves this one's", async () => {
  // A page's worth of men after the league's, so the last of them is on the next page.
  const lastMan = MADE_UP_CODES + PLAYERS_PAGE;
  await league.t.run(async (ctx) => {
    for (let code = MADE_UP_CODES; code <= lastMan; code += 1) await ctx.db.insert("players", { ...GONE, playerId: code });
    await ctx.db.insert("playerMatchStats", completeRecord(lastMan, LAST_SEASON.fixtureId, { minutes: 45 }, { season: TESTS_SEASON - 1 }));
  });

  await rebuildTotals(TESTS_SEASON - 1);

  expect(await sakaTotals(TESTS_SEASON - 1)).toEqual({ minutes: 90, goals_scored: 3 });
  expect(await league.t.run((ctx) => playerSeasonTotals(ctx, TESTS_SEASON - 1, lastMan))).toEqual({ minutes: 45 });
  expect(await sakaTotals()).toEqual({});
});

test("a rebuild sets a man whose records have all gone to nothing, so his totals are never more than his matches", async () => {
  await rebuildTotals();
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("playerMatchStats").collect()) if (row.playerId === SAKA.playerId) await ctx.db.delete("playerMatchStats", row._id);
  });
  await rebuildTotals();
  expect(await sakaTotals()).toEqual({});
});
