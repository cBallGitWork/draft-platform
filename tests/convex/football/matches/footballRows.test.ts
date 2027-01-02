// The one writer of the site's clubs, players and fixtures (footballRows.ts, #3467): Sportmonks'
// read writes them, a competition at a time (S20.39), each sync touching its own competition's rows
// alone.

import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import type { Doc } from "../../../../convex/_generated/dataModel";
import { CLUB_COLOURS } from "../../../../convex/football/clubs/clubColours";
import schema from "../../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../../convex/shared/competitions";
import { BATCH_SIZE } from "../../../../convex/shared/syncRuns";
import { HOUR_MS, seasonStartYear } from "../../../../convex/shared/time";
import { ARSENAL, insertClubs, insertDroppedPlayer, insertPlayers, rowIdOf, SAKA } from "../../../support/convex/footballRows.harness";
import { held, NOTHING_CHANGED } from "../../../support/convex/seasonSync.harness";
import { PL_SHIFT, premierLeagueOn, SCOTTISH, sync, syncs, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { freshConvex, pendingJobs, type TestConvex } from "../../../support/convex/test.harness";
import { waiverLeague } from "../../../support/convex/waivers.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

useSportmonks();
let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

const { upsertClubs, upsertPlayers, upsertFixtures } = internal.football.matches.footballRows;
const { markDropped } = internal.football.matches.droppedRows;
const THREE = ["clubs", "players", "fixtures"] as const;
const scouted = () => t.run(async (ctx) => (await ctx.db.query("scoutingPlayers").collect()).filter(({ droppedAt }) => droppedAt === undefined).map(rowIdOf));
const manHeld = (code: number) => t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique());
/** A competition's whole read of its players: these sent, and any other it holds marked. */
async function playersRead(competition: number, ...men: Pick<Doc<"players">, "playerId" | "name" | "fullName" | "clubId">[]) {
  await t.mutation(upsertPlayers, { competition, rows: men });
  const paginationOpts = { cursor: null, numItems: BATCH_SIZE };
  return t.mutation(markDropped, { table: "players", competition, sentKeys: men.map(rowIdOf), droppedAt: Date.now(), paginationOpts });
}
/** A man no league has met: every test league holds Saka by his own code. */
const MAN = { playerId: SAKA.playerId + 6000, name: SAKA.name, fullName: SAKA.fullName, clubId: ARSENAL.clubId };
const SCOTSMAN = { ...MAN, playerId: MAN.playerId + 1, name: "Scotsman", fullName: "A Scotsman" };

test("S20.39: a Sportmonks read writes the site's clubs, players and fixtures, each naming its competition, and no table of its own is left for them", async () => {
  await premierLeagueOn(t);
  await sync(t);

  const all = await held(t);
  for (const table of THREE) {
    const of = (competition: number) => all[table].filter((row) => row.competition === competition).map(rowIdOf);
    expect(of(SCOTTISH).length).toBeGreaterThan(0);
    expect(of(PREMIER_LEAGUE)).toEqual(of(SCOTTISH).map((code) => code + PL_SHIFT));
    expect(all[table].length).toBe(of(SCOTTISH).length * 2);
  }
  expect(Object.keys(schema.tables).filter((name) => /^sportmonks(Clubs|Players|Fixtures)$/.test(name))).toEqual([]);
});

test("S20.39: a Scottish read marks none of the Premier League's rows dropped, those naming no competition among them", async () => {
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [SAKA, { ...SAKA, playerId: SCOTSMAN.playerId, competition: PREMIER_LEAGUE }]);
    await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: ARSENAL.clubId, kickoff: null });
  });
  const before = await held(t);
  await sync(t);
  await sync(t);

  const after = await held(t);
  for (const table of THREE) expect(after[table].filter((row) => row.competition !== SCOTTISH)).toEqual(before[table]);
  const [, again] = (await syncs(t)).map(({ outcome }) => outcome);
  expect(again).toMatchObject({ ok: true, clubs: NOTHING_CHANGED, players: NOTHING_CHANGED, fixtures: NOTHING_CHANGED });
});

/** Gameweek 1's first match kicked off an hour ago. */
async function seasonBegun() {
  const kickoff = Date.now() - HOUR_MS;
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 1, round: 1, homeClubId: ARSENAL.clubId, awayClubId: ARSENAL.clubId + 1, kickoff, competition: PREMIER_LEAGUE });
    await ctx.db.insert("gameweekStarts", { competition: PREMIER_LEAGUE, season: seasonStartYear(kickoff), gameweek: 1, firstKickoff: kickoff, recordedAt: kickoff });
  });
}

test("S12.3: once the season has begun, the sync keeps when it first held a man at his club now, for the game log's weeks since he moved (#4503)", async () => {
  const clubSince = async (code: number) => (await manHeld(code))?.clubSince;
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [MAN] });
  expect(await clubSince(MAN.playerId)).toBeUndefined();

  await seasonBegun();
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [MAN] });
  expect(await clubSince(MAN.playerId)).toBeUndefined();

  const before = Date.now();
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ ...MAN, clubId: ARSENAL.clubId + 1 }, SCOTSMAN] });
  expect(await clubSince(MAN.playerId)).toBeGreaterThanOrEqual(before);
  expect(await clubSince(SCOTSMAN.playerId)).toBeGreaterThanOrEqual(before);
});

test("S12.3: a man dropped after the season has begun and sent again at the same club gets a fresh date (#4638)", async () => {
  await seasonBegun();
  await playersRead(PREMIER_LEAGUE, MAN);
  await t.run(async (ctx) => {
    const man = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", MAN.playerId)).unique())!;
    await ctx.db.patch("players", man._id, { clubSince: undefined });
  });
  await playersRead(PREMIER_LEAGUE);
  const before = Date.now();
  await playersRead(PREMIER_LEAGUE, MAN);
  expect((await manHeld(MAN.playerId))?.clubSince).toBeGreaterThanOrEqual(before);
});

test("S12.3: a man who changes club before the season has begun gets a fresh date, so an old one never stands beside his new club (#4638)", async () => {
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [MAN] });
  await t.run(async (ctx) => {
    const man = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", MAN.playerId)).unique())!;
    await ctx.db.patch("players", man._id, { clubSince: 1 });
  });
  const before = Date.now();
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ ...MAN, clubId: ARSENAL.clubId + 1 }] });
  expect((await manHeld(MAN.playerId))?.clubSince).toBeGreaterThanOrEqual(before);
});

/** MAN's held row with `fields` changed. */
const patchMan = (fields: Partial<Doc<"players">>) =>
  t.run(async (ctx) => {
    const man = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", MAN.playerId)).unique())!;
    await ctx.db.patch("players", man._id, fields);
  });

test("S12.3: only a man coming to the league once the season has begun is dated as arriving, never one who changes club (#4806)", async () => {
  await seasonBegun();
  const before = Date.now();
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [MAN] });
  expect((await manHeld(MAN.playerId))?.arrivedAt).toBeGreaterThanOrEqual(before);
  await patchMan({ arrivedAt: undefined });
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ ...MAN, clubId: ARSENAL.clubId + 1 }] });
  expect(await manHeld(MAN.playerId)).not.toHaveProperty("arrivedAt");
});

const { holdTeamSheetMen } = internal.football.matches.footballRows;
/** A team sheet naming `men`, each by his code, at `clubId`. */
const namedOnSheet = (clubId: number, ...men: (typeof MAN)[]) =>
  t.mutation(holdTeamSheetMen, { fixtureId: 1, men: men.map(({ playerId, name }) => ({ playerId, teamId: clubId, name })) });

test("S20.52: once the season has begun, a man a team sheet brings from another competition, or names for the first time, is dated at his club as arriving (#4806)", async () => {
  await seasonBegun();
  await t.run((ctx) => insertPlayers(ctx, [{ ...SCOTSMAN, competition: SCOTTISH, positions: ["CB"] }]));
  const before = Date.now();
  await namedOnSheet(ARSENAL.clubId, SCOTSMAN, MAN);
  for (const code of [SCOTSMAN.playerId, MAN.playerId]) {
    const man = await manHeld(code);
    expect(man?.clubSince).toBeGreaterThanOrEqual(before);
    expect(man?.arrivedAt).toBe(man?.clubSince);
  }
});

test("S20.52: a man a team sheet brings back to the league at another club loses his old date, before the season or after it has begun (#4806)", async () => {
  await t.run((ctx) => insertDroppedPlayer(ctx, { ...MAN, clubSince: 1, arrivedAt: 1 }, 2));
  const before = Date.now();
  await namedOnSheet(ARSENAL.clubId + 1, MAN);
  expect((await manHeld(MAN.playerId))?.clubSince).toBeGreaterThanOrEqual(before);

  await seasonBegun();
  await patchMan({ clubSince: 1, droppedAt: 2 });
  await namedOnSheet(ARSENAL.clubId, MAN);
  const back = await manHeld(MAN.playerId);
  expect({ clubSince: back?.clubSince, arrivedAt: back?.arrivedAt }).toEqual({ clubSince: expect.any(Number), arrivedAt: back?.clubSince });
  expect(back!.clubSince).toBeGreaterThanOrEqual(before);
});

test("S20.39: a man in both leagues' squads stays the Premier League's, and moves once the Premier League stops sending him", async () => {
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.playerId)).toMatchObject({ competition: SCOTTISH });
  await playersRead(PREMIER_LEAGUE, MAN);
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.playerId)).toMatchObject({ competition: PREMIER_LEAGUE });
  expect((await manHeld(MAN.playerId))?.droppedAt).toBeUndefined();

  await playersRead(PREMIER_LEAGUE);
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.playerId)).toMatchObject({ competition: SCOTTISH });
  expect((await manHeld(MAN.playerId))?.droppedAt).toBeUndefined();
});

test("S20.39: only the Premier League's players join Scouting and waivers, and only one of them leaving ends claims for him", async () => {
  ({ t } = await waiverLeague());
  const onWaivers = () => t.run(async (ctx) => (await ctx.db.query("waiverPlayers").collect()).map(({ playerId }) => playerId));
  /** Everyone whose claims a queued job ends: the league's own squads among them, which these short reads leave out. */
  const leavers = async () => (await pendingJobs(t, internal.football.matches.afterFootballSync.playersLeftIn)).flatMap(({ args }) => (args[0] as { playerIds: number[] }).playerIds);
  await playersRead(PREMIER_LEAGUE, MAN);
  await playersRead(SCOTTISH, SCOTSMAN);
  expect(await scouted()).toContain(MAN.playerId);
  expect(await scouted()).not.toContain(SCOTSMAN.playerId);
  expect(await onWaivers()).toContain(MAN.playerId);
  expect(await onWaivers()).not.toContain(SCOTSMAN.playerId);

  await playersRead(SCOTTISH);
  expect((await manHeld(SCOTSMAN.playerId))?.droppedAt).toBeDefined();
  expect(await leavers()).not.toContain(SCOTSMAN.playerId);
  expect(await leavers()).not.toContain(MAN.playerId);
  await playersRead(PREMIER_LEAGUE);
  expect(await leavers()).toContain(MAN.playerId);
  expect(await scouted()).not.toContain(MAN.playerId);
});

test("S20.39: another competition's match keeps its own round and starts no Premier League round", async () => {
  const match = { fixtureId: SM.oldFirm, gameweek: 12, homeClubId: SM.celtic, awayClubId: SM.rangers, kickoff: Date.now() };
  const roundsStarted = () => t.run(async (ctx) => (await ctx.db.query("roundStarts").collect()).map(({ round }) => round));
  await t.mutation(upsertFixtures, { competition: SCOTTISH, rows: [match] });
  expect((await held(t)).fixtures).toMatchObject([{ ...match, competition: SCOTTISH }]);
  expect(await roundsStarted()).toEqual([]);
  await t.mutation(upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...match, fixtureId: match.fixtureId + PL_SHIFT }] });
  expect(await roundsStarted()).toEqual([match.gameweek]);
});

test("a Premier League match keeps the feed's round, and keeps it once postponed with none, for the game log's row (spec/12, The player card; #4164)", async () => {
  const match = { fixtureId: SM.oldFirm + PL_SHIFT, gameweek: 29, homeClubId: ARSENAL.clubId, awayClubId: ARSENAL.clubId + 1, kickoff: Date.now() };
  const round = async () => (await held(t)).fixtures.find(({ fixtureId }) => fixtureId === match.fixtureId)?.round;
  await t.mutation(upsertFixtures, { competition: PREMIER_LEAGUE, rows: [match] });
  expect(await round()).toBe(29);
  await t.mutation(upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...match, gameweek: null, kickoff: null }] });
  expect(await round()).toBe(29);
});

test("S20.39: a club gets its first colours by its short name, never by FPL's code for another club", async () => {
  // Sportmonks' id for Liverpool is FPL's code for Chelsea.
  const liverpool = { clubId: 8, name: "Liverpool", shortName: "LIV" };
  await t.mutation(upsertClubs, { competition: PREMIER_LEAGUE, rows: [liverpool] });
  const [colours] = await t.run((ctx) => ctx.db.query("clubColours").collect());
  const { primary } = Object.values(CLUB_COLOURS).find(({ shortName }) => shortName === liverpool.shortName)!;
  expect(colours).toMatchObject({ clubId: liverpool.clubId, primary });
});
