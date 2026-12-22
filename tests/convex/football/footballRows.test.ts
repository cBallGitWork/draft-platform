// The one writer of the site's clubs, players and fixtures (footballRows.ts, #3467): Sportmonks'
// read writes them, a competition at a time (S20.39), each sync touching its own competition's rows
// alone; FPL's sync no longer writes them, and still writes the gameweeks and scores.

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { CLUB_COLOURS } from "../../../convex/football/clubColours";
import schema from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { BATCH_SIZE } from "../../../convex/shared/syncRuns";
import { ARSENAL, insertClubs, insertPlayers, SAKA } from "../../support/convex/footballRows.harness";
import { fakeFpl, held, NOTHING_CHANGED } from "../../support/convex/footballSync.harness";
import { PL_SHIFT, premierLeagueOn, SCOTTISH, sync, syncs, useSportmonks } from "../../support/convex/sportmonks.harness";
import { freshConvex, pendingJobs, type TestConvex } from "../../support/convex/test.harness";
import { waiverLeague } from "../../support/convex/waivers.harness";
import { RECORDED_COUNT, recordedFpl } from "../../support/recorded/fpl.payloads";
import { SM } from "../../support/recorded/sportmonks.payloads";

useSportmonks();
let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

const { upsertClubs, upsertPlayers, upsertFixtures, markDropped } = internal.football.footballRows;
const THREE = ["clubs", "players", "fixtures"] as const;
const scouted = () => t.run(async (ctx) => (await ctx.db.query("scoutingPlayers").collect()).filter(({ droppedAt }) => droppedAt === undefined).map(({ code }) => code));
const manHeld = (code: number) => t.run((ctx) => ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).unique());
/** A competition's whole read of its players: these sent, and any other it holds marked. */
async function playersRead(competition: number, ...men: Pick<Doc<"players">, "code" | "name" | "fullName" | "clubCode">[]) {
  await t.mutation(upsertPlayers, { competition, rows: men });
  const paginationOpts = { cursor: null, numItems: BATCH_SIZE };
  return t.mutation(markDropped, { table: "players", competition, sentKeys: men.map(({ code }) => code), droppedAt: Date.now(), paginationOpts });
}
/** A man no league has met: every test league holds Saka by his own code. */
const MAN = { code: SAKA.code + 6000, name: SAKA.name, fullName: SAKA.fullName, clubCode: ARSENAL.code };
const SCOTSMAN = { ...MAN, code: MAN.code + 1, name: "Scotsman", fullName: "A Scotsman" };

test("S20.39: a Sportmonks read writes the site's clubs, players and fixtures, each naming its competition, and no table of its own is left for them", async () => {
  await premierLeagueOn(t);
  await sync(t);

  const all = await held(t);
  for (const table of THREE) {
    const of = (competition: number) => all[table].filter((row) => row.competition === competition).map(({ code }) => code);
    expect(of(SCOTTISH).length).toBeGreaterThan(0);
    expect(of(PREMIER_LEAGUE)).toEqual(of(SCOTTISH).map((code) => code + PL_SHIFT));
    expect(all[table].length).toBe(of(SCOTTISH).length * 2);
  }
  expect(Object.keys(schema.tables).filter((name) => /^sportmonks(Clubs|Players|Fixtures)$/.test(name))).toEqual([]);
});

test("S20.39: a Scottish read marks none of the Premier League's rows dropped, those naming no competition among them", async () => {
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [SAKA, { ...SAKA, code: SCOTSMAN.code, competition: PREMIER_LEAGUE }]);
    await ctx.db.insert("fixtures", { code: 1, gameweek: 1, homeClubCode: ARSENAL.code, awayClubCode: ARSENAL.code, kickoff: null });
  });
  const before = await held(t);
  await sync(t);
  await sync(t);

  const after = await held(t);
  for (const table of THREE) expect(after[table].filter((row) => row.competition !== SCOTTISH)).toEqual(before[table]);
  const [, again] = (await syncs(t)).map(({ outcome }) => outcome);
  expect(again).toMatchObject({ ok: true, clubs: NOTHING_CHANGED, players: NOTHING_CHANGED, fixtures: NOTHING_CHANGED });
});

test("S20.39: a man in both leagues' squads stays the Premier League's, and moves once the Premier League stops sending him", async () => {
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.code)).toMatchObject({ competition: SCOTTISH });
  await playersRead(PREMIER_LEAGUE, MAN);
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.code)).toMatchObject({ competition: PREMIER_LEAGUE });
  expect((await manHeld(MAN.code))?.droppedAt).toBeUndefined();

  await playersRead(PREMIER_LEAGUE);
  await playersRead(SCOTTISH, MAN);
  expect(await manHeld(MAN.code)).toMatchObject({ competition: SCOTTISH });
  expect((await manHeld(MAN.code))?.droppedAt).toBeUndefined();
});

test("S20.39: only the Premier League's players join Scouting and waivers, and only one of them leaving ends claims for him", async () => {
  ({ t } = await waiverLeague());
  const onWaivers = () => t.run(async (ctx) => (await ctx.db.query("waiverPlayers").collect()).map(({ playerCode }) => playerCode));
  /** Everyone whose claims a queued job ends: the league's own squads among them, which these short reads leave out. */
  const leavers = async () => (await pendingJobs(t, internal.football.afterFootballSync.playersLeftIn)).flatMap(({ args }) => (args[0] as { playerCodes: number[] }).playerCodes);
  await playersRead(PREMIER_LEAGUE, MAN);
  await playersRead(SCOTTISH, SCOTSMAN);
  expect(await scouted()).toContain(MAN.code);
  expect(await scouted()).not.toContain(SCOTSMAN.code);
  expect(await onWaivers()).toContain(MAN.code);
  expect(await onWaivers()).not.toContain(SCOTSMAN.code);

  await playersRead(SCOTTISH);
  expect((await manHeld(SCOTSMAN.code))?.droppedAt).toBeDefined();
  expect(await leavers()).not.toContain(SCOTSMAN.code);
  expect(await leavers()).not.toContain(MAN.code);
  await playersRead(PREMIER_LEAGUE);
  expect(await leavers()).toContain(MAN.code);
  expect(await scouted()).not.toContain(MAN.code);
});

test("S20.39: another competition's match keeps its own round and starts no Premier League round", async () => {
  const match = { code: SM.oldFirm, gameweek: 12, homeClubCode: SM.celtic, awayClubCode: SM.rangers, kickoff: Date.now() };
  const roundsStarted = () => t.run(async (ctx) => (await ctx.db.query("roundStarts").collect()).map(({ round }) => round));
  await t.mutation(upsertFixtures, { competition: SCOTTISH, rows: [match] });
  expect((await held(t)).fixtures).toMatchObject([{ ...match, competition: SCOTTISH }]);
  expect(await roundsStarted()).toEqual([]);
  await t.mutation(upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...match, code: match.code + PL_SHIFT }] });
  expect(await roundsStarted()).toEqual([match.gameweek]);
});

test("S20.39: a club gets its first colours by its short name, never by FPL's code for another club", async () => {
  // Sportmonks' id for Liverpool is FPL's code for Chelsea.
  const liverpool = { code: 8, name: "Liverpool", shortName: "LIV" };
  await t.mutation(upsertClubs, { competition: PREMIER_LEAGUE, rows: [liverpool] });
  const [colours] = await t.run((ctx) => ctx.db.query("clubColours").collect());
  const { primary } = Object.values(CLUB_COLOURS).find(({ shortName }) => shortName === liverpool.shortName)!;
  expect(colours).toMatchObject({ code: liverpool.code, primary });
});

test("S20.39: FPL's sync leaves the clubs, players and fixtures held as they are, and still writes the gameweeks and scores", async () => {
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [SAKA]);
  });
  const before = await held(t);
  vi.stubGlobal("fetch", fakeFpl(recordedFpl()));
  await t.action(internal.football.footballSync.run, { trigger: "manual" });

  const after = await held(t);
  for (const table of THREE) expect(after[table]).toEqual(before[table]);
  expect(after.gameweeks).toHaveLength(RECORDED_COUNT.gameweeks);
  expect(await t.run(async (ctx) => (await ctx.db.query("matchScores").collect()).length)).toBe(RECORDED_COUNT.fixtures);
});
