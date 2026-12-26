// The go or no-go list after a season load (#3446; spec/20 S20.39, S20.40): what is held, counted by
// season, and each thing missing named. The league here is two clubs meeting home and away in two
// seasons, whole; each test then takes one thing out of it.

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import type { MutationCtx } from "../../../../convex/_generated/server";
import { STARTER_COUNT } from "../../../../convex/lineup/lineup";
import { DAY_MS } from "../../../../convex/shared/time";
import { ARSENAL, CHELSEA, completeRecord, insertSeasonPoints, insertSetPositions } from "../../../support/convex/footballRows.harness";
import { PREMIER_LEAGUE, SCOTTISH, WRITES } from "../../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../../support/convex/test.harness";

const THIS_SEASON = 2026;
const SEASON_LOADED = 2025;
const NOW = Date.UTC(THIS_SEASON, 11, 23, 12);
const COMPETITION = PREMIER_LEAGUE;
const CLUBS = [ARSENAL, CHELSEA];
const MEN_STARTING = CLUBS.length * STARTER_COUNT;
/** Each club's eleven, by code. */
const elevenOf = (club: { clubId: number }) => Array.from({ length: STARTER_COUNT }, (_, index) => club.clubId * 1000 + index);
const ALL_STARTING = CLUBS.flatMap(elevenOf);
const [KEEPER] = ALL_STARTING;
const NOBODY = 77_777;
/** A season's two matches. */
const meetingsIn = (season: number) => [
  { fixtureId: season * 10 + 1, gameweek: 1, home: ARSENAL.clubId, away: CHELSEA.clubId, kickoff: Date.UTC(season, 8, 1, 14) },
  { fixtureId: season * 10 + 2, gameweek: 2, home: CHELSEA.clubId, away: ARSENAL.clubId, kickoff: Date.UTC(season, 9, 1, 14) },
];
const [FIRST, SECOND] = meetingsIn(THIS_SEASON).map(({ fixtureId }) => fixtureId);
const [PAST] = meetingsIn(SEASON_LOADED).map(({ fixtureId }) => fixtureId);

let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  t = freshConvex(true);
  await t.run(async (ctx) => {
    for (const club of CLUBS) await ctx.db.insert("clubs", { ...club, competition: COMPETITION });
    for (const club of CLUBS) for (const code of elevenOf(club)) {
      await ctx.db.insert("players", { playerId: code, name: `Man ${code}`, fullName: `Man ${code}`, clubId: club.clubId, competition: COMPETITION });
      await insertSetPositions(ctx, code, ["CB"]);
    }
    for (const season of [THIS_SEASON, SEASON_LOADED]) await insertSeason(ctx, season);
    await ctx.db.insert("sportmonksSyncs", { competition: COMPETITION, trigger: "manual", ranAt: NOW, outcome: syncedWith([]) });
    await ctx.db.insert("sportmonksPositionsSyncs", { competition: COMPETITION, trigger: "manual", ranAt: NOW, outcome: placedWith({}) });
  });
});

const syncedWith = (problems: { fixtureId: number; problem: string }[]) =>
  ({ ok: true as const, clubs: WRITES(2), players: WRITES(22), fixtures: WRITES(2), rounds: WRITES(2), scores: { received: 2, written: 2, problems } });
const placedWith = (parts: { matchesLeft?: number; unknownLabels?: string[] }) =>
  ({ ok: true as const, matchesRead: 4, matchesLeft: 0, startsAdded: 88, labelsReceived: 22, labelsChanged: 22, unknownFormations: [], unknownLabels: [], ...parts });

async function insertSeason(ctx: MutationCtx, season: number) {
  const dropped = season === THIS_SEASON ? {} : { droppedAt: NOW };
  for (const { fixtureId, gameweek, home, away, kickoff } of meetingsIn(season)) {
    await ctx.db.insert("fixtures", { fixtureId, gameweek, homeClubId: home, awayClubId: away, kickoff, competition: COMPETITION, ...dropped });
    await ctx.db.insert("matchStatsStatus", { fixtureId, competition: COMPETITION, state: "locked", fullTimeAt: kickoff, completeAt: kickoff, lockedAt: kickoff, lastReadAt: kickoff });
    for (const man of ALL_STARTING) await ctx.db.insert("playerMatchStats", { ...completeRecord(man, fixtureId, { minutes: 90 }, { season }), state: "locked" });
  }
  for (const man of ALL_STARTING) {
    await ctx.db.insert("playerSeasonStats", { competition: COMPETITION, season, playerId: man, stats: { minutes: 180 } });
    await insertSeasonPoints(ctx, season, man, { CB: 4 });
  }
}

const check = (competition = COMPETITION) => t.action(internal.football.feed.sportmonksReloadCheck.run, { competition });
const statusId = async (ctx: MutationCtx, code: number) => (await ctx.db.query("matchStatsStatus").withIndex("by_fixtureId", (q) => q.eq("fixtureId", code)).unique())!._id;
const matchId = async (ctx: MutationCtx, code: number) => (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", code)).unique())!._id;
const playerId = async (ctx: MutationCtx, code: number) => (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!._id;
const recordId = async (ctx: MutationCtx, code: number, man: number) =>
  (await ctx.db.query("playerMatchStats").withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", code).eq("playerId", man)).unique())!._id;

test("S20.39 S20.40: everything held is a go, counted by season, newest first", async () => {
  const counts = { clubs: 2, rounds: 2, matches: 2, played: 2, withStats: 2, locked: 2, players: MEN_STARTING, totals: MEN_STARTING, points: MEN_STARTING };
  expect(await check()).toEqual({
    ok: true,
    problems: [],
    seasons: [{ season: "2026/27", ...counts }, { season: "2025/26", ...counts }],
    now: { clubs: 2, players: MEN_STARTING, withPosition: MEN_STARTING, withoutPosition: 0 },
  });
});

/** One thing wrong with the league, and what the check says of it. */
const faults: [string, (ctx: MutationCtx) => Promise<unknown>, string[]][] = [
  ["a match missing", async (ctx) => {
    await ctx.db.delete("fixtures", await matchId(ctx, FIRST));
  }, [
    `stats are held for matches that aren't: ${FIRST}`,
    "2026/27: 1 matches for 2 clubs, not 2",
    "2026/27: 1 rounds for 2 clubs, not 2",
    `2026/27: players' stats held for matches that aren't in it: ${FIRST}`,
  ]],
  ["a match with no stats", async (ctx) => ctx.db.delete("matchStatsStatus", await statusId(ctx, PAST)), [`2025/26: matches played without full stats: ${PAST}`]],
  ["a match with a man's stats still to come", async (ctx) => ctx.db.patch("matchStatsStatus", await statusId(ctx, SECOND), { state: "provisional" }), [`2026/27: matches played without full stats: ${SECOND}`]],
  ["a match not locked", async (ctx) => ctx.db.patch("matchStatsStatus", await statusId(ctx, PAST), { state: "complete" }), [`2025/26: matches with full stats and not locked: ${PAST}`]],
  ["a starter missing", async (ctx) => ctx.db.delete("playerMatchStats", await recordId(ctx, SECOND, KEEPER)), [`2026/27: matches without ${MEN_STARTING} starters: ${SECOND}`]],
  ["a man no row is held for", async (ctx) => ctx.db.delete("players", await playerId(ctx, KEEPER)), [`players named by a match or a position, and not held: ${KEEPER}`]],
  ["a man at a club no row is held for", async (ctx) => ctx.db.patch("players", await playerId(ctx, KEEPER), { clubId: NOBODY }), [`clubs named by a match or a player, and not held: ${NOBODY}`]],
  ["a man who has started, with no position", async (ctx) => {
    const row = (await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", KEEPER)).unique())!;
    await ctx.db.patch("playerPositions", row._id, { set: [], starts: [{ fixtureId: FIRST, kickoff: NOW, formation: null, line: null, place: null }] });
  }, [`players who have started a match and have no position: ${KEEPER}`]],
  ["a man with no totals", async (ctx) => {
    const row = (await ctx.db.query("playerSeasonStats").withIndex("by_playerId_and_competition_and_season", (q) => q.eq("playerId", KEEPER).eq("competition", COMPETITION).eq("season", SEASON_LOADED)).unique())!;
    await ctx.db.delete("playerSeasonStats", row._id);
  }, [`2025/26: players who played and have no season totals: ${KEEPER}`]],
  ["a man with no points", async (ctx) => {
    const row = (await ctx.db.query("playerSeasonPoints").withIndex("by_competition_and_season_and_playerId", (q) => q.eq("competition", COMPETITION).eq("season", SEASON_LOADED).eq("playerId", KEEPER)).unique())!;
    await ctx.db.delete("playerSeasonPoints", row._id);
  }, [`2025/26: players with season totals and no season points: ${KEEPER}`]],
  ["a club with no match", (ctx) => ctx.db.insert("clubs", { clubId: NOBODY, name: "Nobody", shortName: "NOB", competition: COMPETITION }), [`clubs held as this season's with no match in it: ${NOBODY}`]],
  ["a row naming no competition", (ctx) => ctx.db.insert("clubs", { clubId: NOBODY, name: "Nobody", shortName: "NOB" }), ["clubs holds a row that names no competition"]],
  ["a failed read", (ctx) => ctx.db.insert("sportmonksSyncs", { competition: COMPETITION, trigger: "cron", ranAt: NOW, outcome: { ok: false, error: "answered 503" } }), ["the last read of clubs, players and matches failed: answered 503"]],
  ["a score that couldn't be taken", (ctx) => ctx.db.insert("sportmonksSyncs", { competition: COMPETITION, trigger: "cron", ranAt: NOW, outcome: syncedWith([{ fixtureId: FIRST, problem: "no score" }]) }), [`the last read couldn't take the scores of matches ${FIRST}`]],
  ["positions not all read", (ctx) => ctx.db.insert("sportmonksPositionsSyncs", { competition: COMPETITION, trigger: "cron", ranAt: NOW, outcome: placedWith({ matchesLeft: 3, unknownLabels: ["Libero"] }) }), ["positions: 3 matches still to read", "positions: labels the site doesn't know: Libero"]],
];

test.each(faults)("%s is a no-go, and named", async (_fault, make, problems) => {
  await t.run(async (ctx) => void (await make(ctx)));
  expect(await check()).toMatchObject({ ok: false, problems });
});

test("a match still to play, one abandoned and one waiting for a date are no problem", async () => {
  await t.run(async (ctx) => {
    for (const code of [FIRST, SECOND]) await ctx.db.delete("matchStatsStatus", await statusId(ctx, code));
    await ctx.db.insert("abandonedMatches", { fixtureId: FIRST, at: NOW });
    await ctx.db.patch("fixtures", await matchId(ctx, SECOND), { kickoff: NOW + DAY_MS });
  });
  const later = await check();
  expect(later.problems).toEqual([]);
  expect(later.seasons[0]).toMatchObject({ season: "2026/27", matches: 2, played: 0, withStats: 0 });

  await t.run(async (ctx) => ctx.db.patch("fixtures", await matchId(ctx, SECOND), { kickoff: null }));
  expect((await check()).seasons[0]).toMatchObject({ season: "2026/27", matches: 2, played: 0 });
});

test("a man now in another competition's club is held, so he is no problem", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("clubs", { clubId: NOBODY, name: "Celtic", shortName: "CEL", competition: SCOTTISH });
    await ctx.db.patch("players", await playerId(ctx, KEEPER), { competition: SCOTTISH, clubId: NOBODY });
  });
  expect(await check()).toMatchObject({ ok: true, now: { players: MEN_STARTING - 1 } });
});

test("a long list is cut at twenty, saying how many more", async () => {
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("playerSeasonPoints").withIndex("by_competition_and_season_and_playerId", (q) => q.eq("competition", COMPETITION).eq("season", THIS_SEASON)).collect()) await ctx.db.delete("playerSeasonPoints", row._id);
  });
  expect((await check()).problems).toEqual([expect.stringMatching(/^2026\/27: players with season totals and no season points: (\d+, ){19}\d+ and 2 more$/)]);
});

test("a competition never loaded is refused, never a go", async () => {
  await expect(check(SCOTTISH)).rejects.toThrow("holds no matches");
});
