import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { QueryCtx } from "../../../convex/_generated/server";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { inTestGameweek, isTestGameweek, leavingTestGameweeks, refuseTestGameweeks, testGameweekRefusal, testGameweeksHeld } from "../../../convex/shared/testGameweeks";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { LIVE_WINDOW_MS } from "../../../convex/football/feed/dueMatches";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { GOALS } from "../../../convex/scoring/statKeys";
import { ARSENAL, CHELSEA, COVENTRY, insertClubs, insertPlayerRows, insertSeasonGameweeks, SAKA, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { HULL_CITY } from "../../support/convex/matchStats.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, everyRow, type TestConvex } from "../../support/convex/test.harness";

// What the real feed, and the admin by hand, can't do to a gameweek test mode has played or ended
// (spec/20 S20.47): each writer is tried on gameweek 17, which has a row, and changes nothing.

/** Three hours after gameweek 17's matches kicked off: late stats and the live tick both read them. */
const NOW = Date.parse("2026-12-19T18:00:00Z");
const KICKED_OFF = NOW - 3 * HOUR_MS;
const PLAYED = 171;
const ALSO_PLAYED = 172;
const NEXT_WEEK = 181;
/** Last season's gameweek 17's match: numbered the same, and still the feed's to load. */
const YEAR_BEFORE = 90;
const SYNCED = [
  { fixtureId: PLAYED, gameweek: 17, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: KICKED_OFF },
  { fixtureId: ALSO_PLAYED, gameweek: 17, homeClubId: COVENTRY.clubId, awayClubId: HULL_CITY.clubId, kickoff: KICKED_OFF },
  { fixtureId: NEXT_WEEK, gameweek: 18, homeClubId: CHELSEA.clubId, awayClubId: ARSENAL.clubId, kickoff: KICKED_OFF + WEEK_MS },
];

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment(NOW);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA, COVENTRY, HULL_CITY]);
    await insertPlayerRows(ctx, [SAKA]);
    await insertSeasonGameweeks(ctx);
    // As the feed first sent them, so each round's window opens at its own first kickoff.
    for (const { gameweek, kickoff } of [SYNCED[0], SYNCED[2]]) {
      await ctx.db.insert("roundStarts", { competition: PREMIER_LEAGUE, season: TESTS_SEASON, round: gameweek, firstKickoff: kickoff, recordedAt: NOW });
    }
    for (const fixture of SYNCED) await ctx.db.insert("fixtures", { ...fixture, competition: PREMIER_LEAGUE });
    await ctx.db.insert("fixtures", { ...SYNCED[0], fixtureId: YEAR_BEFORE, kickoff: Date.parse("2025-12-20T15:00:00Z"), droppedAt: NOW });
    await ctx.db.insert("testGameweeks", { season: TESTS_SEASON, gameweek: 17, how: "recording", state: "playing", fixtureIds: [], startedAt: NOW, movedAt: NOW });
  });
});

const footballNow = async () => {
  const { fixtures, matchScores, matchStatsStatus, playerMatchStats, liveMatchPrints, abandonedMatches, abandonedMarksTakenBack } = await everyRow(t);
  return { fixtures, matchScores, matchStatsStatus, playerMatchStats, liveMatchPrints, abandonedMatches, abandonedMarksTakenBack };
};
const goalIn = (fixtureId: number) => ({ playerId: SAKA.playerId, fixtureId, started: true, played: true, arrived: true, stats: { [GOALS]: 1 } });
const score = (fixtureId: number) => ({ fixtureId, state: "live" as const, homeGoals: 1, awayGoals: 0, minutes: 60 });
const readIn = (fixtureId: number) => ({ fixtureId, competition: PREMIER_LEAGUE, readAt: NOW, records: [goalIn(fixtureId)] });
const send = (rows: { fixtureId: number; gameweek: number | null; homeClubId: number; awayClubId: number; kickoff: number | null }[]) =>
  t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows });
const markDropped = (sentKeys: number[]) =>
  t.mutation(internal.football.matches.footballRows.markDropped, { table: "fixtures", competition: PREMIER_LEAGUE, sentKeys, droppedAt: NOW, paginationOpts: { cursor: null, numItems: 100 } });

/** Everything the feed can do to a match. */
const FEED: Record<string, (fixtureId: number) => Promise<unknown>> = {
  "a new kickoff": (code) => send([{ ...SYNCED.find((each) => each.fixtureId === code)!, kickoff: KICKED_OFF + 2 * HOUR_MS }]),
  "a postponement": (code) => send([{ ...SYNCED.find((each) => each.fixtureId === code)!, kickoff: null }]),
  "a match no longer sent": (code) => markDropped(SYNCED.map((each) => each.fixtureId).filter((each) => each !== code)),
  "a score": (code) => t.mutation(internal.football.matches.matchScores.upsertScores, { readBy: "live", competition: PREMIER_LEAGUE, readAt: NOW, reads: [score(code)] }),
  "live stats": (code) => t.mutation(internal.stats.liveStats.upsertLive, { ...readIn(code), minute: 60 }),
  "full-time stats": (code) => t.mutation(internal.stats.matchStats.upsertMatch, readIn(code)),
  "a season's load": (code) => t.mutation(internal.stats.matchStats.upsertMatch, { ...readIn(code), loading: true }),
  "an abandoned call": (code) => t.mutation(internal.match.abandonedMatches.calledByFeed, { fixtureId: code, called: "abandoned" }),
};

describe("S20.47: the real feed changes nothing in a gameweek from the moment test mode starts it", () => {
  test.each(Object.keys(FEED))("%s", async (what) => {
    const before = await footballNow();
    await FEED[what](PLAYED);
    expect(await footballNow()).toEqual(before);
  });

  test("late stats don't read its matches", async () => {
    const { matches } = await t.query(internal.stats.matchStatsDue.due, { now: NOW, competition: PREMIER_LEAGUE });
    expect(matches).toEqual([]);
  });

  test("a mark is not taken back for a replay", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("abandonedMatches", { fixtureId: PLAYED, at: KICKED_OFF - WEEK_MS, teamSheet: [] });
      await ctx.db.insert("abandonedMarksTakenBack", { fixtureId: ALSO_PLAYED, at: KICKED_OFF - WEEK_MS });
    });
    const before = await footballNow();
    await t.mutation(internal.match.abandonedMatches.takeBackForReplays, {});
    expect(await footballNow()).toEqual(before);
  });

  test("a match given a new date in its window is in no gameweek, rather than joining it", async () => {
    await send([{ ...SYNCED[2], kickoff: KICKED_OFF + 2 * HOUR_MS }]);
    const moved = await t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).find(({ fixtureId }) => fixtureId === NEXT_WEEK));
    expect(moved).toMatchObject({ kickoff: KICKED_OFF + 2 * HOUR_MS, gameweek: null });
  });
});

test("S20.47: every other match is still the feed's: the next gameweek's, and last season's of the same number", async () => {
  await send([{ ...SYNCED[2], kickoff: SYNCED[2].kickoff + HOUR_MS }]);
  await FEED["full-time stats"](NEXT_WEEK);
  await FEED["a season's load"](YEAR_BEFORE);
  const { fixtures, playerMatchStats } = await everyRow(t);
  expect(fixtures).toContainEqual(expect.objectContaining({ fixtureId: NEXT_WEEK, gameweek: 18, kickoff: SYNCED[2].kickoff + HOUR_MS }));
  expect(playerMatchStats).toHaveLength(2);
});

test.each(Object.keys(FEED))("S20.47: %s is still written for a match in any other gameweek while one is held", async (what) => {
  // Kicked off by now, as a match can't be called abandoned before.
  vi.setSystemTime(NOW + WEEK_MS);
  const before = await footballNow();
  await FEED[what](NEXT_WEEK);
  expect(await footballNow()).not.toEqual(before);
});

describe("S20.47: the admin can't change one by hand either", () => {
  const admin = async () => asAdmin(t);
  const refusal = testGameweekRefusal(17);
  test.each([
    ["moving its match out", async () => (await admin()).mutation(api.gameweeks.matchMoves.move, { fixtureId: PLAYED, gameweek: 18 })],
    ["moving a match in", async () => (await admin()).mutation(api.gameweeks.matchMoves.move, { fixtureId: NEXT_WEEK, gameweek: 17 })],
    ["marking a match abandoned", async () => (await admin()).mutation(api.match.abandonedMatches.mark, { fixtureId: PLAYED })],
    ["taking a mark back", async () => (await admin()).mutation(api.match.abandonedMatches.unmark, { fixtureId: ALSO_PLAYED })],
    ["settling a dubious goal", async () => (await admin()).mutation(api.stats.dubiousGoals.settle, { fixtureId: PLAYED, eventId: 1, assisterId: null })],
    ["setting its deadline", async () => (await admin()).mutation(api.admin.testMode.setDeadline, { gameweek: 17, deadline: NOW + MINUTE_MS })],
  ])("%s", async (_, attempt) => {
    await t.run((ctx) => ctx.db.insert("abandonedMatches", { fixtureId: ALSO_PLAYED, at: KICKED_OFF, teamSheet: [] }));
    await admin();
    const before = await everyRow(t);
    await expectRefused(attempt(), refusal);
    expect(await everyRow(t)).toEqual(before);
  });

  test("a move he made into it can't be cleared, nor one out of it", async () => {
    await t.run((ctx) => ctx.db.insert("matchMoves", { competition: PREMIER_LEAGUE, fixtureId: NEXT_WEEK, gameweek: 18, unmoved: 17, movedAt: NOW }));
    await expectRefused((await admin()).mutation(api.gameweeks.matchMoves.move, { fixtureId: NEXT_WEEK, gameweek: null }), refusal);
  });
});

describe("with the test-only setting off, as on the live site", () => {
  beforeEach(() => vi.stubEnv(E2E_FUNCTIONS_SETTING, ""));

  test("S20.47: the guard reads nothing from the database", async () => {
    const db = new Proxy({}, { get: () => { throw new Error("read the database"); } });
    const ctx = { db } as QueryCtx;
    const rows = [SYNCED[0]];
    expect((await testGameweeksHeld(ctx)).size).toBe(0);
    expect(await isTestGameweek(ctx, 17)).toBe(false);
    expect(await inTestGameweek(ctx, PLAYED)).toBe(false);
    expect(await leavingTestGameweeks(ctx, rows)).toBe(rows);
    expect(await refuseTestGameweeks(ctx, [17])).toBeUndefined();
  });

  test.each(Object.keys(FEED))("S20.47: the feed writes %s as it always has, whatever the table holds", async (what) => {
    const before = await footballNow();
    await FEED[what](PLAYED);
    expect(await footballNow()).not.toEqual(before);
  });

  test("S20.47: late stats read its matches", async () => {
    const { matches } = await t.query(internal.stats.matchStatsDue.due, { now: NOW, competition: PREMIER_LEAGUE });
    expect(matches.map(({ fixtureId }) => fixtureId).sort()).toEqual([PLAYED, ALSO_PLAYED]);
    expect(NOW - KICKED_OFF).toBeLessThan(LIVE_WINDOW_MS);
  });
});
