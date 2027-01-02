import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { ARSENAL, insertPlayers } from "../../support/convex/footballRows.harness";
import { BLANK, CAMEO, MATCHES, holdStarsPlayers, lockedRecord, refreshEveryone, starsRows } from "../../support/convex/stars.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { everyJobRuns, pendingJobs, ROWS_TO_THE_CAP } from "../../support/convex/test.harness";

// A player gone from the Premier League keeps his stars while a squad in any league holds him, so
// his manager still sees them, and loses them once none does (#11, starsRefresh.ts).

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], atConvexLimits: true }));
  await holdStarsPlayers(t);
  await refreshEveryone(t);
  await t.run(async (ctx) => {
    const cameo = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", CAMEO.playerId)).unique())!;
    await ctx.db.patch("players", cameo._id, { droppedAt: Date.now() });
  });
});

const annHolds = (playerId: number) => t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId }));

test("gone but on a squad, he keeps his row through a refresh of everyone, and is still ranked", async () => {
  await annHolds(CAMEO.playerId);
  const before = (await starsRows(t)).get(CAMEO.playerId);

  await refreshEveryone(t);

  expect((await starsRows(t)).get(CAMEO.playerId)?.ratings).toEqual(before?.ratings);
  // Still four in the pool: two above Blank is 50%, 2.5 stars.
  expect((await starsRows(t)).get(BLANK.playerId)?.ratings[0].stars).toBe(2.5);
});

test("gone and on no squad, he loses his row, and a match locking after doesn't give it back", async () => {
  await refreshEveryone(t);
  expect((await starsRows(t)).has(CAMEO.playerId)).toBe(false);

  await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureId: MATCHES[0] });
  await everyJobRuns(t);

  expect((await starsRows(t)).has(CAMEO.playerId)).toBe(false);
});

test("S20.39: moved to another competition's club and on no squad, he loses his row like any other gone", async () => {
  await t.run(async (ctx) => {
    const cameo = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", CAMEO.playerId)).unique())!;
    await ctx.db.patch("players", cameo._id, { droppedAt: undefined, competition: SCOTTISH });
  });
  await refreshEveryone(t);
  expect((await starsRows(t)).has(CAMEO.playerId)).toBe(false);
});

test("gone but on a squad, a match locking keeps his row", async () => {
  await annHolds(CAMEO.playerId);

  await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureId: MATCHES[0] });
  await everyJobRuns(t);

  expect((await starsRows(t)).get(CAMEO.playerId)).toMatchObject({ matches: MATCHES.length });
});

test(`more gone players than a page, ${PLAYERS_PAGE + 1}, are worked through a page at a time, then everyone is ranked`, ROWS_TO_THE_CAP, async () => {
  const many = Array.from({ length: PLAYERS_PAGE + 1 }, (_, index) => ({ playerId: 5000 + index, name: `G${index}`, fullName: `G${index}`, clubId: ARSENAL.clubId, positions: ["ST" as const] }));
  await t.run(async (ctx) => {
    await insertPlayers(ctx, many);
    for (const { playerId } of many) for (const fixtureId of MATCHES) await ctx.db.insert("playerMatchStats", lockedRecord(playerId, fixtureId, { minutes: 90 }));
  });
  await refreshEveryone(t);
  await annHolds(many[0].playerId);
  await t.run(async (ctx) => {
    for (const { playerId } of many) {
      const player = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", playerId)).unique())!;
      await ctx.db.patch("players", player._id, { droppedAt: Date.now() });
    }
  });

  await t.mutation(internal.stars.starsRefresh.refreshAll, { cursor: null });
  await everyJobRuns(t);

  const rows = await starsRows(t);
  expect(many.filter(({ playerId }) => rows.has(playerId)).map(({ playerId }) => playerId)).toEqual([many[0].playerId]);
  expect(await pendingJobs(t)).toHaveLength(0);
});
