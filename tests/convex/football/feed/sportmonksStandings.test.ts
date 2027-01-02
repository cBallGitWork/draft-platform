// Each competition's real table stored by the six-hourly read (spec/18 S18.2, #3824), from the
// recorded Scottish table (sportmonks-standings.json), and rewritten live by the live tick
// while its match is on (S18.4, #3825), from the recorded live one (sportmonks-live-standings.json).

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { standingsOf, tableLive } from "../../../../convex/football/competitionTable/standings";
import { DAY_MS, HOUR_MS } from "../../../../convex/shared/time";
import { SM_STANDING } from "../../../../convex/football/feed/sportmonksIds";
import { SPORTMONKS, type RawStanding } from "../../../../convex/football/feed/sportmonksRaw";
import { LIVE_TABLE_FAILED } from "../../../../convex/football/feed/sportmonksStandings";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead, sportmonksLiveStandings, sportmonksStandings } from "../../../support/recorded/sportmonks.payloads";
import { FULL_TIME_NOW, fullTimeRead, SCOTTISH, stubSportmonks, sync, syncs, ticks, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();

/** A club's row in a table as sent. */
const clubRow = (table: RawStanding[], clubId: number) => table.find((row) => row.participant_id === clubId)!;

/** Each club's row held: competition, season, club, place, P W D L GF GA GD Pts. */
const tableHeld = (t: TestConvex) =>
  t.run(async (ctx) =>
    (await ctx.db.query("clubStandings").collect()).map((row) => [
      row.competition,
      row.season,
      row.clubId,
      row.position,
      row.played,
      row.won,
      row.drawn,
      row.lost,
      row.goalsFor,
      row.goalsAgainst,
      row.goalDifference,
      row.points,
    ]),
  );

test("S18.2: a run stores each club's place and P W D L GF GA GD Pts as Sportmonks' table sends them, for its competition and season", async () => {
  const t = freshConvex();
  await sync(t);

  const [row] = await syncs(t);
  expect(row.outcome).toMatchObject({ ok: true, standings: { received: 3, inserted: 3, updated: 0 } });
  expect(await tableHeld(t)).toEqual([
    [SCOTTISH, 2026, SM.rangers, 1, 18, 14, 3, 1, 37, 15, 22, 45],
    [SCOTTISH, 2026, SM.celtic, 2, 18, 14, 1, 3, 44, 16, 28, 43],
    [SCOTTISH, 2026, SM.hearts, 11, 19, 5, 3, 11, 22, 32, -10, 18],
  ]);
});

test("S18.2: a run again rewrites only the clubs whose row in the table changed", async () => {
  const t = freshConvex();
  await sync(t);
  const standings = sportmonksStandings();
  Object.assign(clubRow(standings, SM.hearts), { position: 10, points: 19 });
  Object.assign(clubRow(standings, SM.celtic), { points: 46 });
  await sync(t, { standings });

  const [, second] = await syncs(t);
  expect(second.outcome).toMatchObject({ ok: true, standings: { received: 3, inserted: 0, updated: 2 } });
  expect((await tableHeld(t)).map((held) => [held[2], held[3], held[11]])).toEqual([
    [SM.rangers, 1, 45],
    [SM.celtic, 2, 46],
    [SM.hearts, 10, 19],
  ]);
});

/** One live tick, Sportmonks answering the Old Firm as `read`, Celtic 2-1 up at 67 minutes unless
 *  given, and the live table as `table`. */
async function tickWith(t: TestConvex, table: RawStanding[], read = sportmonksLiveRead()) {
  stubSportmonks(async () => Response.json(read), table);
  await t.action(internal.football.feed.sportmonksLive.tick, {});
}

/** Each club's row held as the live tick leaves it: club, place, points, provisional, and its place as the gameweek began. */
const liveHeld = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.query("clubStandings").collect()).map((row) => [row.clubId, row.position, row.points, row.provisional, row.gameweekStart]));

/** The recorded live table with Celtic and Rangers swapped: Celtic 1st, Rangers 2nd. */
function celticAboveRangers(): RawStanding[] {
  const table = sportmonksLiveStandings();
  Object.assign(clubRow(table, SM.rangers), { position: 2 });
  Object.assign(clubRow(table, SM.celtic), { position: 1 });
  return table;
}

const oldFirmGameweek = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!.gameweek!);

test("S18.4: during a match the tick rewrites its competition's table from Sportmonks' live one, provisional until the match is at full time", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);

  await tickWith(t, sportmonksLiveStandings());
  expect((await tableHeld(t)).map((held) => held.slice(2))).toEqual([
    [SM.rangers, 1, 18, 14, 3, 1, 37, 15, 22, 45],
    [SM.celtic, 2, 19, 14, 2, 3, 44, 16, 28, 44],
    [SM.hearts, 9, 20, 6, 3, 11, 23, 32, -9, 21],
  ]);
  const began = (position: number, points: number) => ({ gameweek, position, points });
  expect(await liveHeld(t)).toEqual([
    [SM.rangers, 1, 45, true, began(1, 45)],
    [SM.celtic, 2, 44, true, began(2, 43)],
    [SM.hearts, 9, 21, true, began(11, 18)],
  ]);

  vi.setSystemTime(FULL_TIME_NOW);
  await tickWith(t, sportmonksLiveStandings(), fullTimeRead());
  expect((await liveHeld(t)).map(([clubId, , , provisional]) => [clubId, provisional])).toEqual([
    [SM.rangers, false],
    [SM.celtic, false],
    [SM.hearts, false],
  ]);
});

test("S18.4: each club keeps its place as the gameweek began through every live read of it, and a later gameweek's first read takes it again", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);

  await tickWith(t, celticAboveRangers());
  await tickWith(t, sportmonksLiveStandings());
  await tickWith(t, celticAboveRangers());
  expect(await liveHeld(t)).toEqual([
    [SM.rangers, 2, 45, true, { gameweek, position: 1, points: 45 }],
    [SM.celtic, 1, 44, true, { gameweek, position: 2, points: 43 }],
    [SM.hearts, 9, 21, true, { gameweek, position: 11, points: 18 }],
  ]);

  // The match moved to the next gameweek: its first read keeps the table as the last one left it.
  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    await ctx.db.patch(fixture._id, { gameweek: gameweek + 1 });
  });
  await tickWith(t, sportmonksLiveStandings());
  expect((await liveHeld(t)).map(([clubId, position, , , began]) => [clubId, position, began])).toEqual([
    [SM.rangers, 1, { gameweek: gameweek + 1, position: 2, points: 45 }],
    [SM.celtic, 2, { gameweek: gameweek + 1, position: 1, points: 44 }],
    [SM.hearts, 9, { gameweek: gameweek + 1, position: 9, points: 21 }],
  ]);
});

test("S18.2, S18.4: the Scottish table held gives the competition's table in the feed's order, and a live read it provisional with each club's places moved", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);
  const shown = (liveGameweek: number | null) => t.run((ctx) => standingsOf(ctx, SCOTTISH, { gameweek: liveGameweek, playing: liveGameweek !== null }));

  const before = await shown(null);
  expect(before.rows.map(({ club, position, played, points, moved }) => [club.clubId, position, played, points, moved])).toEqual([
    [SM.rangers, 1, 18, 45, null],
    [SM.celtic, 2, 18, 43, null],
    [SM.hearts, 11, 19, 18, null],
  ]);
  expect(before.provisional).toBe(false);

  await tickWith(t, celticAboveRangers());
  const live = await shown(gameweek);
  expect(live.rows.map(({ club, position, moved }) => [club.clubId, position, moved])).toEqual([
    [SM.celtic, 1, 1],
    [SM.rangers, 2, -1],
    [SM.hearts, 9, 2],
  ]);
  expect(live.provisional).toBe(true);
});

test("S18.4: a live table the tick can't read fails its competition's row, naming the table, and leaves the held one as it was", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  const before = await tableHeld(t);
  const missing = sportmonksLiveStandings();
  clubRow(missing, SM.celtic).details = clubRow(missing, SM.celtic).details!.filter(({ type_id }) => type_id !== SM_STANDING.played);

  await tickWith(t, missing);
  const [row] = await ticks(t);
  expect(row.outcome).toEqual({ ok: false, error: `${LIVE_TABLE_FAILED}: ${SPORTMONKS} sent club ${SM.celtic}'s table row with no played` });
  expect(await tableHeld(t)).toEqual(before);
  // The match itself was written before the table was read.
  expect(await t.run((ctx) => ctx.db.query("sportmonksMatches").collect())).toHaveLength(1);
});

test("S18.2: a table row missing a figure, or a club sent twice, fails the run and stores no table", async () => {
  silenceConsoleError();
  const t = freshConvex();
  const missing = sportmonksStandings();
  clubRow(missing, SM.celtic).details = clubRow(missing, SM.celtic).details!.filter(({ type_id }) => type_id !== SM_STANDING.goalsAgainst);
  await sync(t, { standings: missing });
  const twice = sportmonksStandings();
  await sync(t, { standings: [...twice, clubRow(twice, SM.celtic)] });

  const [first, second] = await syncs(t);
  expect(first.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic}'s table row with no goalsAgainst`) });
  expect(second.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic} twice in its table`) });
  expect(await tableHeld(t)).toEqual([]);
});

/** The Scottish table as the section would show it now. */
const shownNow = (t: TestConvex) => t.run(async (ctx) => standingsOf(ctx, SCOTTISH, await tableLive(ctx, SCOTTISH)));

/** The Old Firm's held score set to `state`, as a read other than the live tick stores it. */
const oldFirmNow = (t: TestConvex, state: "upcoming" | "fullTime") =>
  t.run(async (ctx) => {
    const score = (await ctx.db.query("matchScores").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    await ctx.db.patch(score._id, { state });
  });

test("S18.4: a table the live tick marked provisional reads as final once a later read stores the match at full time, with no tick after it", async () => {
  const t = freshConvex();
  await sync(t);
  await tickWith(t, sportmonksLiveStandings());
  expect((await shownNow(t)).provisional).toBe(true);

  // The ten-minute read, its late stats in, finishes the match: no match is on, so no tick follows.
  await oldFirmNow(t, "fullTime");
  expect((await shownNow(t)).provisional).toBe(false);
});

test("S18.4: a table reads as final once the match is at full time though the last tick's table read failed", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  await tickWith(t, sportmonksLiveStandings());
  const missing = sportmonksLiveStandings();
  clubRow(missing, SM.celtic).details = [];

  vi.setSystemTime(FULL_TIME_NOW);
  await tickWith(t, missing, fullTimeRead());
  expect((await ticks(t))[1].outcome).toMatchObject({ ok: false });
  expect((await liveHeld(t)).every(([, , , provisional]) => provisional === true)).toBe(true);
  expect((await shownNow(t)).provisional).toBe(false);
});

test("S18.4, S05.6: an abandoned match with no new date doesn't hold the table's gameweek live, and one given a later kickoff in it does", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);
  await tickWith(t, sportmonksLiveStandings());
  // The gameweek's other matches at full time, and the Old Firm abandoned, which the feeds read as not started.
  const kickoff = await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    const { _id, _creationTime, ...read } = (await ctx.db.query("matchScores").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    const others = (await ctx.db.query("fixtures").collect()).filter((match) => match.gameweek === gameweek && match.fixtureId !== SM.oldFirm);
    for (const { fixtureId } of others) {
      const held = await ctx.db.query("matchScores").withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId)).unique();
      if (held === null) await ctx.db.insert("matchScores", { ...read, fixtureId, state: "fullTime" });
      else await ctx.db.patch(held._id, { state: "fullTime" });
    }
    await ctx.db.insert("abandonedMatches", { fixtureId: SM.oldFirm, at: fixture.kickoff! + HOUR_MS });
    return fixture.kickoff!;
  });
  await oldFirmNow(t, "upcoming");
  expect((await shownNow(t)).liveGameweek).toBeNull();

  // Its replay, dated later in the same gameweek.
  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    await ctx.db.patch(fixture._id, { kickoff: kickoff + 3 * DAY_MS });
  });
  expect((await shownNow(t)).liveGameweek).toBe(gameweek);
});
