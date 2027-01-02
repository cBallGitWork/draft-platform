import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import { lastGameweeksTotals, periodPointsIn } from "../../../convex/scouting/period";
import { per90PanelOf } from "../../../convex/scouting/per90Figures";
import { PERIOD_GAMEWEEKS, type Period } from "../../../convex/scouting/periods";
import { inTenths } from "../../../convex/scoring/values";
import { siteDeadline } from "../../../convex/scoring/siteVersions";
import { WEEK_MS } from "../../../convex/shared/time";
import { COMMISSIONER, actingAs, type TestConvex, ANN } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, PALMER, PL_GAMEWEEKS, SAKA, completeRecord, insertGameweekStarts, insertLockedStatus } from "../../support/convex/footballRows.harness";
import { playersListed } from "../../support/convex/playersList.harness";
import { holdSeasonTotals, scoutingLeague } from "../../support/convex/scouting.harness";
import { RECORDED_SEASON } from "../../support/recorded/season.payloads";
import { at, GOALS_AT_9 } from "../../support/convex/seasonPoints.harness";
import { documentsReadBy, SLOW_TEST } from "../../support/convex/test.harness";
import { holdExampleScoring, holdSiteScoring } from "../../support/convex/siteScoring.harness";

// Scouting's period (#1028, story 3; Craig, 9 Nov 2026, on #1028, answer 5): the list, his per-90
// panel and Compare over the last 4 or 6 finished Premier League gameweeks, a match he missed
// counting 0 minutes, and before the season's first match, last season's final 4 or 6.

const KICKOFF = Date.parse("2026-08-15T14:00:00Z");

/** One match a gameweek, a week apart, from `first`. */
const match = (gameweek: number, first = KICKOFF, droppedAt?: number) => ({
  fixtureId: first === KICKOFF ? gameweek : 100 + gameweek,
  gameweek,
  homeClubId: ARSENAL.clubId,
  awayClubId: CHELSEA.clubId,
  kickoff: first + (gameweek - 1) * WEEK_MS,
  ...(droppedAt === undefined ? {} : { droppedAt }),
});
/** A match read at full time. */
const fullTime = (ctx: MutationCtx, fixtureId: number) => insertLockedStatus(ctx, fixtureId, KICKOFF);
/** Saka's stats in a gameweek: a goal in each from the third. */
const sakaIn = (gameweek: number): Record<string, number> => (gameweek >= 3 ?{ minutes: 90, goals_scored: 1 } : { minutes: 90 });

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await scoutingLeague([SAKA, PALMER]));
  await t.run((ctx) => holdExampleScoring(ctx));
});

/** Gameweeks 1 to 7 of 2026/27, 1 to 6 finished; Saka plays every one, Palmer only the first. */
const thisSeason = () =>
  t.run(async (ctx) => {
    for (let gameweek = 1; gameweek <= 7; gameweek++) {
      await ctx.db.insert("fixtures", match(gameweek));
      if (gameweek <= 6) await fullTime(ctx, gameweek);
      await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, gameweek, gameweek === 7 ? { minutes: 90, goals_scored: 5 } : sakaIn(gameweek)));
    }
    await insertGameweekStarts(ctx, match(7).kickoff);
    await ctx.db.insert("playerMatchStats", completeRecord(PALMER.playerId, 1, { minutes: 90, goals_scored: 1 }));
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 630, goals_scored: 9 });
  });

const listOver = async (period: Period) =>
  playersListed(await actingAs(t, ANN), leagueId, { period });
const rowOf = async (period: Period, code: number) => (await listOver(period)).players.find((player) => player.playerId === code)!;

test("over the last 4 finished gameweeks, the list adds up those matches only, a gameweek still being played left out", async () => {
  await thisSeason();
  const list = await listOver("last4");
  expect(list.periodGameweeks).toEqual([3, 4, 5, 6]);
  expect((await rowOf("last4", SAKA.playerId)).figures).toMatchObject({ minutes: 360, goals: 4 });
  expect((await listOver("last6")).periodGameweeks).toEqual([1, 2, 3, 4, 5, 6]);
  expect((await rowOf("last6", SAKA.playerId)).figures).toMatchObject({ minutes: 540, goals: 4 });
});

test("a player who missed the period's matches has 0 minutes there, and no points", async () => {
  await thisSeason();
  const palmer = await rowOf("last4", PALMER.playerId);
  expect(palmer.figures.minutes).toBe(0);
  expect(palmer.points).toBeNull();
  expect((await rowOf("last6", PALMER.playerId)).figures).toMatchObject({ minutes: 90, goals: 1 });
});

test("read for a few players only, each man's points come out as the list's, and nobody else's records are read", async () => {
  await thisSeason();
  const read = await t.run(async (ctx) => {
    const last = await lastGameweeksTotals(ctx, PERIOD_GAMEWEEKS.last6, [SAKA.playerId]);
    return { gameweeks: last.gameweeks, players: [...last.totals.keys()], points: (await periodPointsIn(ctx, leagueId, last))(SAKA.playerId, ["W"], undefined) };
  });
  const { points } = await rowOf("last6", SAKA.playerId);
  expect(points).not.toBeNull();
  expect(read).toEqual({ gameweeks: [1, 2, 3, 4, 5, 6], players: [SAKA.playerId], points });
});

/** A whole season of ten matches a gameweek, all finished, Arsenal playing in the first of each. */
const wholeSeason = () =>
  t.run(async (ctx) => {
    for (let gameweek = 1; gameweek <= PL_GAMEWEEKS; gameweek++) {
      for (let game = 0; game < 10; game++) {
        const code = gameweek * 100 + game;
        const clubs = game === 0 ? {} : { homeClubId: 500 + game, awayClubId: 600 + game };
        await ctx.db.insert("fixtures", { ...match(gameweek), fixtureId: code, ...clubs });
        await fullTime(ctx, code);
      }
      await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, gameweek * 100, { minutes: 90, goals_scored: 1 }));
    }
    await insertGameweekStarts(ctx, match(PL_GAMEWEEKS).kickoff);
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 90 * PL_GAMEWEEKS });
  });
const lastSixOf = (...codes: number[]) => documentsReadBy(t, async (ctx) => [...(await lastGameweeksTotals(ctx, PERIOD_GAMEWEEKS.last6, codes)).totals.values()]);

test("a few players' last 6 gameweeks read those gameweeks' matches, and a man's records in his own club's, never the season's", SLOW_TEST, async () => {
  await wholeSeason();
  const none = (await lastSixOf()).documents;
  const { output, documents } = await lastSixOf(SAKA.playerId);
  expect(output).toMatchObject([{ minutes: 540, goals_scored: 6 }]);
  // The season's gameweek starts, 6 gameweeks of 10 matches and their statuses, and the season's own two rows.
  expect(none).toBeLessThanOrEqual(PL_GAMEWEEKS + 6 * 10 * 2 + 4);
  // His own row, and one record a gameweek.
  expect(documents - none).toBe(1 + 6);
});

test("a man who changed clubs in the last 6 gameweeks keeps his matches for the old one", async () => {
  await thisSeason();
  await t.run(async (ctx) => {
    const saka = (await ctx.db.query("players").collect()).find(({ playerId }) => playerId === SAKA.playerId)!;
    await ctx.db.patch("players", saka._id, { clubId: ARSENAL.clubId + 1000 });
  });
  expect((await lastSixOf(SAKA.playerId)).output).toMatchObject([{ minutes: 540, goals_scored: 4 }]);
});

test("the season keeps the season's totals, and the points column is the season points", async () => {
  await thisSeason();
  const saka = await rowOf("season", SAKA.playerId);
  expect(saka.figures).toMatchObject({ minutes: 630, goals: 9 });
  expect(saka.points).toBe(saka.seasonPoints);
  expect((await listOver("season")).periodGameweeks).toEqual([]);
});

test("his points over the period are his matches there at his main position, a league's override counting in a match's place", async () => {
  await thisSeason();
  const lastFour = [3, 4, 5, 6].map((gameweek) => at(sakaIn(gameweek), "W"));
  expect((await rowOf("last4", SAKA.playerId)).points).toBe(inTenths(lastFour.reduce((sum, points) => sum + points, 0)));
  await t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId, gameweek: 6, fixtureId: 6, playerId: SAKA.playerId, points: 20, reason: "The feed was wrong", by: COMMISSIONER, at: KICKOFF }),
  );
  expect((await rowOf("last4", SAKA.playerId)).points).toBe(inTenths(lastFour.slice(0, 3).reduce((sum, points) => sum + points, 0) + 20));
});

test("the list sorts by the period's figures", async () => {
  await thisSeason();
  const names = async (period: Period) =>
    (
      await playersListed(await actingAs(t, ANN), leagueId, { sort: { by: "minutes", descending: true }, stat: "goals_scored", period })
    ).players.map((player) => [player.name, player.stat]);
  expect(await names("last4")).toEqual([["Saka", 4], ["Palmer", 0]]);
});

test("his per-90 panel and Compare are over the period too", async () => {
  await thisSeason();
  const ann = await actingAs(t, ANN);
  const everyone = await ann.query(api.scouting.per90.everyone, { leagueId, stat: null, period: "last4" });
  const sakas = everyone.find(({ playerId }) => playerId === SAKA.playerId)!;
  const goals = per90PanelOf(sakas, everyone, null).figures.find(({ stat }) => stat === "goals_scored");
  expect(goals).toMatchObject({ total: 4, perNinety: 1, percentile: 100 });
  const [saka, palmer] = await ann.query(api.scouting.compare.players, { leagueId, codes: [SAKA.playerId, PALMER.playerId], stat: null, period: "last4" });
  expect([saka.minutes, palmer.minutes]).toEqual([360, 0]);
});

/** Before 2026/27's first match: last season's 34 to 38 are held, the feed sending none, and Saka
 *  scored in each. */
const beforeTheSeason = () =>
  t.run(async (ctx) => {
    const LAST_KICKOFF = Date.parse("2025-08-16T14:00:00Z");
    await ctx.db.insert("fixtures", match(1));
    for (let gameweek = 34; gameweek <= 38; gameweek++) {
      const last = match(gameweek, LAST_KICKOFF, KICKOFF);
      await ctx.db.insert("fixtures", last);
      await fullTime(ctx, last.fixtureId);
      await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, last.fixtureId, { minutes: 90, goals_scored: 1 }, { season: 2025 }));
    }
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 450, goals_scored: 5 }, RECORDED_SEASON - 1);
  });
const LAST_FOUR_POINTS = inTenths(4 * at({ minutes: 90, goals_scored: 1 }, "W"));

test("before the season's first match, they are last season's final gameweeks, under the site's set as it stands, with no override", async () => {
  await beforeTheSeason();
  await t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId, gameweek: 38, fixtureId: 138, playerId: SAKA.playerId, points: 20, reason: "The feed was wrong", by: COMMISSIONER, at: KICKOFF }),
  );
  expect((await listOver("last4")).periodGameweeks).toEqual([35, 36, 37, 38]);
  const saka = await rowOf("last4", SAKA.playerId);
  expect(saka.figures).toMatchObject({ minutes: 360, goals: 4 });
  expect(saka.points).toBe(LAST_FOUR_POINTS);
});

test("before the season's first match, a patch waiting for gameweek 1 doesn't price them yet (S14.28)", async () => {
  await beforeTheSeason();
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: structuredClone(GOALS_AT_9), kind: "patch", at: siteDeadline(KICKOFF) }));
  expect(at({ minutes: 90, goals_scored: 1 }, "W", GOALS_AT_9)).not.toBe(at({ minutes: 90, goals_scored: 1 }, "W"));
  expect((await rowOf("last4", SAKA.playerId)).points).toBe(LAST_FOUR_POINTS);
});

test("with no gameweek finished, the period counts none", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", match(1));
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 90 });
  });
  const list = await listOver("last6");
  expect(list.periodGameweeks).toEqual([]);
  expect(list.players.every((player) => player.figures.minutes === 0 && player.points === null)).toBe(true);
});
