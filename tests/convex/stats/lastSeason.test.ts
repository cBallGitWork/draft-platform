import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { positionsNow } from "../../../convex/positions/playerPositions";
import { EVERY_LEAGUE } from "../../../convex/positions/positionSettings";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import type { Line } from "../../../convex/shared/lineNames";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { lastSeasonPoints } from "../../../convex/stats/lastSeason";
import { lastPricedSeason } from "../../../convex/stats/seasonPoints";
import { ARSENAL, completeRecord, insertClubs, insertPlayers, insertSeasonPoints, TESTS_SEASON, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { at } from "../../support/convex/seasonPoints.harness";
import { CENTRE_BACK, played, RIGHT_BACK } from "../../support/convex/positionStarts.harness";
import { holdExampleScoring } from "../../support/convex/siteScoring.harness";
import { everyJobRuns, freshConvex, MADE_UP_CODES, type TestConvex } from "../../support/convex/test.harness";

// Last season's points auto-pick falls back on (#1094), read from the season points rows (S20.40): at
// each player's main position now, as his card opens on (spec/19), and never this season's.

const LAST = TESTS_SEASON - 1;
const player = (code: number, positions: HeldPlayer["positions"]): HeldPlayer => ({ playerId: code, name: `P${code}`, fullName: `P${code}`, clubId: ARSENAL.clubId, positions });

let t: TestConvex;
/** Every player's last season points, each at `lines`' line as a classic league reads him, or with
 *  none at his main position. */
const read = async (lines?: ReadonlyMap<number, Line | null>) =>
  new Map(
    await t.run(async (ctx) => [
      ...(await lastSeasonPoints(ctx, await positionsNow(ctx, EVERY_LEAGUE), async (code) => (lines === undefined ? undefined : (lines.get(code) ?? null)))),
    ]),
  );
const keep = (season: number, playerId: number, points: Record<string, number>, lines?: Record<string, number>) =>
  t.run((ctx) => insertSeasonPoints(ctx, season, playerId, points, lines));
/** This season's first match, which says which season is on. */
const holdThisSeason = () => t.run((ctx) => ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: ARSENAL.clubId, kickoff: Date.UTC(TESTS_SEASON, 8, 1) }));

beforeEach(async () => {
  vi.useFakeTimers();
  t = freshConvex();
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [player(1, ["CAM", "ST"]), player(2, ["CB"]), player(3, [])]);
    await holdExampleScoring(ctx);
  });
});

test("reads each player at his main position, one with no points there on 0, and leaves newcomers out", async () => {
  await keep(LAST, 1, { CAM: 120, ST: 90 });
  await keep(LAST, 2, {});
  await keep(LAST, 3, { ST: 40 });
  expect(await read()).toEqual(
    new Map([
      [1, 120],
      [2, 0],
      [3, 0],
    ]),
  );
});

test("S19.10: one with no position is read where he started most, as Scouting shows him, and on 0 while no start places him", async () => {
  await t.run(async (ctx) => {
    await insertPlayers(ctx, [player(4, [])]);
    const row = await ctx.db.query("playerPositions").filter((q) => q.eq(q.field("playerId"), 3)).unique();
    await ctx.db.patch("playerPositions", row!._id, { starts: played(CENTRE_BACK, CENTRE_BACK, RIGHT_BACK) });
  });
  await keep(LAST, 3, { CB: 70, FB: 90, ST: 40 });
  await keep(LAST, 4, { ST: 40 });
  expect(await read()).toEqual(
    new Map([
      [3, 70],
      [4, 0],
    ]),
  );
});

test("S22.25 in a classic league each player is read at his line, one with none on 0, and one whose row holds no lines is a newcomer until it is priced again", async () => {
  await keep(LAST, 1, { CAM: 120, ST: 90 }, { AM: 140, FWD: 100 });
  await keep(LAST, 2, { CB: 50 }, { DEF: 60 });
  await keep(LAST, 3, { ST: 40 });
  expect(
    await read(
      new Map<number, Line | null>([
        [1, "FWD"],
        [2, null],
        [3, "FWD"],
      ]),
    ),
  ).toEqual(
    new Map([
      [1, 100],
      [2, 0],
    ]),
  );
});

test("reads the newest season priced before the one being played, whose own points it never takes", async () => {
  await holdThisSeason();
  await keep(LAST - 1, 1, { CAM: 300 });
  await keep(LAST, 2, { CB: 50 });
  await keep(TESTS_SEASON, 1, { CAM: 9 });
  expect(await read()).toEqual(new Map([[2, 50]]));
  expect(await t.run((ctx) => lastPricedSeason(ctx))).toBe(LAST);
});

test("between seasons, with no match held, it is the season just played", async () => {
  await keep(LAST, 2, { CB: 50 });
  expect(await t.run((ctx) => lastPricedSeason(ctx))).toBe(LAST);
});

test("S19.8 between seasons, while the finished season's matches are still held, it is the one before that", async () => {
  await holdThisSeason();
  await keep(LAST, 2, { CB: 50 });
  await keep(TESTS_SEASON, 2, { CB: 80 });
  vi.setSystemTime(Date.UTC(TESTS_SEASON + 1, 6, 1));
  expect(await t.run((ctx) => lastPricedSeason(ctx))).toBe(LAST);
});

test("S20.42 another competition's points are never last season's", async () => {
  await t.run((ctx) => ctx.db.insert("playerSeasonPoints", { competition: PREMIER_LEAGUE + 1, season: LAST, playerId: 1, points: { CAM: 5 } }));
  expect(await read()).toEqual(new Map());
});

test("with nothing priced, everyone is a newcomer", async () => {
  await holdThisSeason();
  await keep(TESTS_SEASON, 1, { CAM: 9 });
  expect(await read()).toEqual(new Map());
});

describe("a past season's rows, as they are priced", () => {
  const PLAYED = { minutes: 90, goals_scored: 1 };
  const hold = (playerId: number, stats: Record<string, number>, parts = {}) =>
    t.run((ctx) => ctx.db.insert("playerMatchStats", completeRecord(playerId, 9, stats, { season: LAST, ...parts })));
  const price = () => t.mutation(internal.stats.seasonPoints.rebuildPast, { cursor: null, season: LAST });
  const rows = () => t.run((ctx) => ctx.db.query("playerSeasonPoints").collect());

  test("one who played has his points at every position, and at every line under classic's own set (S22.13, S22.19); one who played none has none; a newcomer has no row", async () => {
    await holdThisSeason();
    await hold(1, PLAYED);
    await hold(2, {}, { started: false, played: false });
    await price();
    const [scorer, unused, ...rest] = await rows();
    expect(rest).toEqual([]);
    expect(scorer.points).toMatchObject({ CAM: at(PLAYED, "CAM"), CB: at(PLAYED, "CB") });
    expect(scorer.lines).toMatchObject({ FWD: scoreMatch(PLAYED, CLASSIC_SCORING, "FWD").total });
    expect(unused).toMatchObject({ playerId: 2, points: {}, lines: {} });
  });

  test("one with no match left in the season loses his row", async () => {
    await holdThisSeason();
    await keep(LAST, 3, { ST: 40 });
    await price();
    expect(await rows()).toEqual([]);
  });

  test("pages on through every player, PLAYERS_PAGE at a time", async () => {
    await holdThisSeason();
    const codes = Array.from({ length: PLAYERS_PAGE + 2 }, (_, index) => MADE_UP_CODES + index);
    await t.run((ctx) => insertPlayers(ctx, codes.map((code) => player(code, ["CB"]))));
    for (const code of codes) await hold(code, PLAYED);
    await price();
    await everyJobRuns(t);
    expect((await rows()).map(({ playerId, season }) => [playerId, season]).toSorted(([one], [other]) => one - other)).toEqual(codes.map((code) => [code, LAST]));
  });

  test("between seasons a change of scoring still prices the season just played again", async () => {
    await t.run((ctx) => ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: LAST, playerId: 1, stats: PLAYED }));
    await t.mutation(internal.stats.seasonPoints.rebuildEveryPast, {});
    const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(jobs.map(({ name, args }) => [name, args[0]])).toEqual([["stats/seasonPoints:rebuildPast", { cursor: null, season: LAST }]]);
  });
});
