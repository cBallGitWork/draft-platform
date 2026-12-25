// Each competition's real table stored by the six-hourly read (spec/18 S18.2, #3824), from the
// recorded Scottish table (sportmonks-docs-standings.json), and rewritten live by the live tick
// while its match is on (S18.4, #3825), from the recorded live one (sportmonks-docs-live-standings.json).

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { standingsOf } from "../../../../convex/football/competitionTable/standings";
import { SM_STANDING } from "../../../../convex/football/feed/sportmonksIds";
import { SPORTMONKS, type RawStanding } from "../../../../convex/football/feed/sportmonksRaw";
import { LIVE_TABLE_FAILED } from "../../../../convex/football/feed/sportmonksStandings";
import { leagueUrl, liveStandingsUrl, standingsUrl } from "../../../../convex/football/feed/sportmonksUrls";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead, sportmonksLiveStandings, sportmonksSeason, sportmonksStandings } from "../../../support/recorded/sportmonks.payloads";
import { fullTimeRead, SCOTTISH, stubSportmonks, sync, syncs, ticks, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();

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
    [SCOTTISH, 2026, SM.celtic, 1, 11, 9, 1, 1, 28, 8, 20, 28],
    [SCOTTISH, 2026, SM.rangers, 2, 11, 6, 3, 2, 20, 11, 9, 21],
    [SCOTTISH, 2026, SM.hearts, 3, 11, 5, 2, 4, 15, 14, 1, 17],
  ]);
});

test("S18.2: a run again rewrites only the clubs whose row in the table changed", async () => {
  const t = freshConvex();
  await sync(t);
  const standings = sportmonksStandings();
  Object.assign(standings[2], { position: 2, points: 30 });
  Object.assign(standings[1], { position: 3 });
  await sync(t, { standings });

  const [, second] = await syncs(t);
  expect(second.outcome).toMatchObject({ ok: true, standings: { received: 3, inserted: 0, updated: 2 } });
  expect((await tableHeld(t)).map((held) => [held[2], held[3], held[11]])).toEqual([
    [SM.celtic, 1, 28],
    [SM.rangers, 3, 21],
    [SM.hearts, 2, 30],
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

/** The recorded live table with Hearts and Rangers swapped: Hearts 2nd, Rangers 3rd. */
function heartsAboveRangers(): RawStanding[] {
  const table = sportmonksLiveStandings();
  Object.assign(table[1], { position: 3 });
  Object.assign(table[2], { position: 2 });
  return table;
}

const oldFirmGameweek = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", SM.oldFirm)).unique())!.gameweek!);

test("S18.4: during a match the tick rewrites its competition's table from Sportmonks' live one, provisional until the match is at full time", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);

  await tickWith(t, sportmonksLiveStandings());
  expect((await tableHeld(t)).map((held) => held.slice(2))).toEqual([
    [SM.celtic, 1, 12, 10, 1, 1, 30, 9, 21, 31],
    [SM.rangers, 2, 12, 6, 3, 3, 21, 13, 8, 21],
    [SM.hearts, 3, 11, 5, 2, 4, 15, 14, 1, 17],
  ]);
  const began = (position: number) => ({ gameweek, position });
  expect(await liveHeld(t)).toEqual([
    [SM.celtic, 1, 31, true, began(1)],
    [SM.rangers, 2, 21, true, began(2)],
    [SM.hearts, 3, 17, true, began(3)],
  ]);

  await tickWith(t, sportmonksLiveStandings(), fullTimeRead());
  expect((await liveHeld(t)).map(([clubId, , , provisional]) => [clubId, provisional])).toEqual([
    [SM.celtic, false],
    [SM.rangers, false],
    [SM.hearts, false],
  ]);
});

test("S18.4: each club keeps its place as the gameweek began through every live read of it, and a later gameweek's first read takes it again", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);

  await tickWith(t, heartsAboveRangers());
  await tickWith(t, sportmonksLiveStandings());
  await tickWith(t, heartsAboveRangers());
  expect(await liveHeld(t)).toEqual([
    [SM.celtic, 1, 31, true, { gameweek, position: 1 }],
    [SM.rangers, 3, 21, true, { gameweek, position: 2 }],
    [SM.hearts, 2, 17, true, { gameweek, position: 3 }],
  ]);

  // The match moved to the next gameweek: its first read keeps the table as the last one left it.
  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", SM.oldFirm)).unique())!;
    await ctx.db.patch(fixture._id, { gameweek: gameweek + 1 });
  });
  await tickWith(t, sportmonksLiveStandings());
  expect((await liveHeld(t)).map(([clubId, position, , , began]) => [clubId, position, began])).toEqual([
    [SM.celtic, 1, { gameweek: gameweek + 1, position: 1 }],
    [SM.rangers, 2, { gameweek: gameweek + 1, position: 3 }],
    [SM.hearts, 3, { gameweek: gameweek + 1, position: 2 }],
  ]);
});

test("S18.2, S18.4: the Scottish table held gives the competition's table in the feed's order, and a live read it provisional with each club's places moved", async () => {
  const t = freshConvex();
  await sync(t);
  const gameweek = await oldFirmGameweek(t);
  const shown = (liveGameweek: number | null) => t.run((ctx) => standingsOf(ctx, SCOTTISH, liveGameweek));

  const before = await shown(null);
  expect(before.rows.map(({ club, position, played, points, moved }) => [club.code, position, played, points, moved])).toEqual([
    [SM.celtic, 1, 11, 28, null],
    [SM.rangers, 2, 11, 21, null],
    [SM.hearts, 3, 11, 17, null],
  ]);
  expect(before.provisional).toBe(false);

  await tickWith(t, heartsAboveRangers());
  const live = await shown(gameweek);
  expect(live.rows.map(({ club, position, moved }) => [club.code, position, moved])).toEqual([
    [SM.celtic, 1, 0],
    [SM.hearts, 2, 1],
    [SM.rangers, 3, -1],
  ]);
  expect(live.provisional).toBe(true);
});

test("S18.4: a live table the tick can't read fails its competition's row, naming the table, and leaves the held one as it was", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  const before = await tableHeld(t);
  const missing = sportmonksLiveStandings();
  missing[0].details = missing[0].details!.filter(({ type_id }) => type_id !== SM_STANDING.played);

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
  missing[0].details = missing[0].details!.filter(({ type_id }) => type_id !== SM_STANDING.goalsAgainst);
  await sync(t, { standings: missing });
  const twice = sportmonksStandings();
  await sync(t, { standings: [...twice, twice[0]] });

  const [first, second] = await syncs(t);
  expect(first.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic}'s table row with no goalsAgainst`) });
  expect(second.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic} twice in its table`) });
  expect(await tableHeld(t)).toEqual([]);
});

test("sportmonksRecording:tables reads a competition's table both ways, saying why Sportmonks refused the live one rather than losing the other", async () => {
  const t = freshConvex();
  const seasonId = sportmonksSeason().league.currentseason!.id;
  const answers: Record<string, () => Response> = {
    [leagueUrl(SCOTTISH)]: () => Response.json({ data: sportmonksSeason().league }),
    [standingsUrl(seasonId)]: () => Response.json({ data: sportmonksStandings() }),
    [liveStandingsUrl(SCOTTISH)]: () => Response.json({ message: "not in your plan" }, { status: 403 }),
  };
  vi.stubGlobal("fetch", async (url: string) => answers[url]());

  const read = await t.action(internal.football.feed.sportmonksRecording.tables, { competition: SCOTTISH });
  expect(read).toMatchObject({ seasonId, season: sportmonksStandings(), live: { refused: expect.stringContaining("answered 403: not in your plan") } });
});
