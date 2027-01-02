// Sportmonks' reads stored (#1391): the six-hourly read into the site's tables and the live tick's
// match rows, each run a row, nothing read or written where the deployment has no token. More than
// one competition: sportmonksCompetitions.test.ts. Its scores: sportmonksScores.test.ts too.

import type { Infer } from "convex/values";
import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { liveFixturesUrl, liveStandingsUrl, scheduleUrl, SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import { upsertScore } from "../../../../convex/football/matches/matchScores";
import type { ScoreRead } from "../../../../convex/football/matches/scoreReads";
import type { scoreReader } from "../../../../convex/schema";
import { freshConvex, silenceConsoleError, everyJobRuns, clockRunsTo } from "../../../support/convex/test.harness";
import { SM, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";
import { fakeSportmonks, FULL_TIME_NOW, fullTimeRead, LIVE_NOW, REFUSED, SCOTTISH, SEASON_ID, stubSportmonks, sync, syncs, ticks, useSportmonks, WRITES } from "../../../support/convex/sportmonks.harness";

useSportmonks();

test("a run fills the Scottish clubs, players, fixtures and rounds by Sportmonks' ids, with each score, and records what it wrote", async () => {
  const t = freshConvex();
  await sync(t);

  const [row] = await syncs(t);
  expect(row).toMatchObject({
    trigger: "manual",
    ranAt: LIVE_NOW,
    outcome: { ok: true, clubs: WRITES(3), players: WRITES(3), fixtures: WRITES(3), rounds: WRITES(2), scores: { received: 3, written: 3, problems: [] } },
  });
  const held = await t.run(async (ctx) => ({
    clubs: (await ctx.db.query("clubs").collect()).map(({ clubId, stadium, capacity, manager }) => [clubId, stadium ?? null, capacity ?? null, manager ?? null]),
    players: (await ctx.db.query("players").collect()).map(({ playerId, clubId }) => [playerId, clubId]),
    fixtures: (await ctx.db.query("fixtures").collect()).map(({ fixtureId, gameweek }) => [fixtureId, gameweek]),
    scores: (await ctx.db.query("matchScores").withIndex("by_fixtureId").collect()).map(({ fixtureId, state }) => [fixtureId, state]),
  }));
  expect(held).toEqual({
    // Each club's ground, capacity and manager where sent (#1938).
    clubs: [
      [SM.celtic, "Celtic Park", 60411, "Martin O'Neill"],
      [SM.rangers, "Ibrox Stadium", null, null],
      [SM.hearts, null, null, null],
    ],
    players: [[SM.schmeichel, SM.celtic], [SM.kyogo, SM.celtic], [SM.tavernier, SM.rangers]],
    fixtures: [[SM.rangersHearts, 11], [SM.oldFirm, 12], [SM.heartsCeltic, 12]],
    scores: [[SM.rangersHearts, "fullTime"], [SM.oldFirm, "live"], [SM.heartsCeltic, "upcoming"]],
  });
});

test("a run again changes nothing held, and marks a man no squad sends on two runs in a row as dropped, kept (#4730)", async () => {
  const t = freshConvex();
  await sync(t);
  const season = sportmonksSeason();
  const celtic = season.teams.find((team) => team.id === SM.celtic)!;
  celtic.players = celtic.players!.filter((man) => man.player_id !== SM.kyogo);
  const kyogo = () => t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", SM.kyogo)).unique());
  await sync(t, { season });
  expect(await kyogo()).toMatchObject({ unsentAt: LIVE_NOW });
  expect(await kyogo()).not.toHaveProperty("droppedAt");
  await sync(t, { season });

  const [, second, third] = await syncs(t);
  const unchanged = { received: 2, inserted: 0, updated: 0, unmarked: 0 };
  expect(second.outcome).toMatchObject({ ok: true, clubs: { ...WRITES(3), inserted: 0 }, players: { ...unchanged, marked: 0 } });
  expect(third.outcome).toMatchObject({ ok: true, players: { ...unchanged, marked: 1 } });
  expect((await kyogo())?.droppedAt).toBe(LIVE_NOW);
});

test("a club held with players but sent with none fails the run and marks nobody as gone (S20.39)", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  for (const none of [[], undefined]) {
    const season = sportmonksSeason();
    season.teams.find((team) => team.id === SM.rangers)!.players = none;
    await sync(t, { season });
  }

  const [, empty, missing] = await syncs(t);
  for (const { outcome } of [empty, missing]) expect(outcome).toMatchObject({ ok: false, error: expect.stringContaining("Sportmonks sent no players for Rangers") });
  const gone = await t.run(async (ctx) => (await ctx.db.query("players").collect()).filter(({ droppedAt }) => droppedAt !== undefined));
  expect(gone).toEqual([]);
});

test("a run that no longer sends a club's ground, capacity or manager clears the held ones (#1938)", async () => {
  const t = freshConvex();
  await sync(t);
  const season = sportmonksSeason();
  const celtic = season.teams.find((team) => team.id === SM.celtic)!;
  celtic.venue = null;
  celtic.coaches = [];
  await sync(t, { season });

  const [, second] = await syncs(t);
  expect(second.outcome).toMatchObject({ ok: true, clubs: { received: 3, inserted: 0, updated: 1 } });
  const held = await t.run((ctx) => ctx.db.query("clubs").withIndex("by_clubId", (q) => q.eq("clubId", SM.celtic)).unique());
  expect([held?.stadium, held?.capacity, held?.manager]).toEqual([undefined, undefined, undefined]);
});

test("S05.68: a run holds each man's shirt number, follows a change at his club, and clears one no longer sent", async () => {
  const t = freshConvex();
  const syncedWith = async (jersey_number: number | null) => {
    const season = sportmonksSeason();
    season.teams.find((team) => team.id === SM.celtic)!.players!.find((man) => man.player_id === SM.kyogo)!.jersey_number = jersey_number;
    await sync(t, { season });
    return (await t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", SM.kyogo)).unique()))?.clubNumber;
  };
  expect(await syncedWith(8)).toBe(8);
  expect(await syncedWith(10)).toBe(10);
  expect(await syncedWith(null)).toBeUndefined();
});

test("a refused read is a failed run's row with Sportmonks' own words, and no table is touched", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t, { refuse: scheduleUrl(SEASON_ID) });
  // The admin's failure email, which this deployment can't send.
  await everyJobRuns(t);

  const [row] = await syncs(t);
  expect(row.outcome).toEqual({ ok: false, error: `${scheduleUrl(SEASON_ID)} answered 403: ${REFUSED}` });
  expect(await t.run((ctx) => ctx.db.query("clubs").collect())).toEqual([]);
});

test("with no token set nothing is read and no row is written, on either job", async () => {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, "");
  const t = freshConvex();
  const fetch = fakeSportmonks();
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: "cron" });
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  expect(fetch).not.toHaveBeenCalled();
  expect([...(await syncs(t)), ...(await ticks(t))]).toEqual([]);
});

test("during a Scottish match the tick reads it in one call, and its table in another, and writes its lineups, stats, events and score, and its row", async () => {
  const t = freshConvex();
  await sync(t);
  const fetch = fakeSportmonks();
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.feed.sportmonksLive.tick, {});

  expect(fetch.mock.calls.map(([url]) => url)).toEqual([liveFixturesUrl([SM.oldFirm]), liveStandingsUrl(SCOTTISH)]);
  expect((await ticks(t)).map(({ ranAt, outcome }) => ({ ranAt, outcome }))).toEqual([
    { ranAt: LIVE_NOW, outcome: { ok: true, matches: [{ fixtureId: SM.oldFirm, ok: true }] } },
  ]);
  const match = await t.run((ctx) => ctx.db.query("sportmonksMatches").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique());
  expect(match?.men.map(({ playerId, started }) => [playerId, started])).toEqual([
    [SM.schmeichel, true],
    [SM.kyogo, true],
    [SM.mcCowan, false],
    [SM.tavernier, true],
  ]);
  expect(match?.events).toHaveLength(6);
  const score = await t.run((ctx) => ctx.db.query("matchScores").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique());
  expect(score).toMatchObject({ state: "live", homeGoals: 2, awayGoals: 1, minutes: 67, readAt: LIVE_NOW });
});

test("a match read at full time is no longer live, so the next tick calls nothing and writes no row", async () => {
  const t = freshConvex();
  await sync(t);
  vi.setSystemTime(FULL_TIME_NOW);
  stubSportmonks(async () => Response.json(fullTimeRead()));
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  const fetch = fakeSportmonks();
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.feed.sportmonksLive.tick, {});

  expect(fetch).not.toHaveBeenCalled();
  expect(await ticks(t)).toHaveLength(1);
});

test("a match the live read leaves out fails on its own in the tick's row", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [] })));
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  // The jobs due now, not the next tick it schedules a minute on (#1999).
  await clockRunsTo(t, Date.now());

  const [row] = await ticks(t);
  expect(row.outcome).toEqual({ ok: true, matches: [{ fixtureId: SM.oldFirm, ok: false, error: `Sportmonks sent no match ${SM.oldFirm}` }] });
});

// Two readers write a match's score (#1546), by matchScores.ts's rule, and the six-hourly read,
// which sends a live match with no minute, never blanks the minute the tick wrote.
type Convex = ReturnType<typeof freshConvex>;
const oldFirmLive: ScoreRead = { fixtureId: SM.oldFirm, state: "live", homeGoals: 2, awayGoals: 1, minutes: null };
const writeAs = (t: Convex, readBy: Infer<typeof scoreReader>, read: ScoreRead, readAt: number) => t.run((ctx) => upsertScore(ctx, { ...read, readBy, competition: SCOTTISH, readAt }));
const oldFirmScore = (t: Convex) =>
  t.run((ctx) => ctx.db.query("matchScores").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique());

test("the six-hourly read during a match keeps the minute the tick wrote", async () => {
  const t = freshConvex();
  await writeAs(t, "live", { ...oldFirmLive, minutes: 67 }, LIVE_NOW);
  expect(await writeAs(t, "sixHourly", oldFirmLive, LIVE_NOW + 1)).toBe(false);
  await writeAs(t, "sixHourly", { ...oldFirmLive, homeGoals: 3 }, LIVE_NOW + 2);

  expect(await oldFirmScore(t)).toMatchObject({ state: "live", homeGoals: 3, minutes: 67, readAt: LIVE_NOW + 2, readBy: "sixHourly" });
});

test("a six-hourly read older than the tick's full time, or newer but still live, never sets the match back to live", async () => {
  const t = freshConvex();
  await writeAs(t, "live", { ...oldFirmLive, state: "fullTime", minutes: 90 }, LIVE_NOW);
  expect(await writeAs(t, "sixHourly", oldFirmLive, LIVE_NOW - 1)).toBe(false);
  expect(await writeAs(t, "sixHourly", oldFirmLive, LIVE_NOW + 1)).toBe(false);

  expect(await oldFirmScore(t)).toMatchObject({ state: "fullTime", minutes: 90, readBy: "live" });
});

test("a reader may move its own read back a state, as for a match abandoned and reset", async () => {
  const t = freshConvex();
  await writeAs(t, "sixHourly", oldFirmLive, LIVE_NOW);
  expect(await writeAs(t, "sixHourly", { ...oldFirmLive, state: "upcoming", homeGoals: null, awayGoals: null }, LIVE_NOW + 1)).toBe(true);

  expect(await oldFirmScore(t)).toMatchObject({ state: "upcoming", minutes: null });
});
