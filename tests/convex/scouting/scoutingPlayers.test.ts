import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import {
  checkScoutingPlayersHeld,
  keepScoutingPlayers,
  sameValue,
  SCOUTING_REBUILD_COMMAND,
  scoutingPlayerById,
} from "../../../convex/scouting/scoutingPlayers";
import { BATCH_SIZE } from "../../../convex/shared/syncRuns";
import { moveSeasonTotals } from "../../../convex/stats/seasonStats";
import { seasonStartYear } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ARSENAL, CHELSEA, GONE, PALMER, SAKA, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";

// Each player's Scouting row (#1559, scoutingPlayers.ts): his name, club, what his positions are
// worked out from and his newest season's totals, copied onto one row by every write to the rows
// they come from, so the players list reads one row a player. The list itself is
// playersList.test.ts's.

const { positions: _, ...SAKA_ROW } = SAKA;
const { positions: __, ...PALMER_ROW } = PALMER;
const KICKOFF = Date.parse("2026-10-11T13:00:00Z");
const NEXT_SEASON_KICKOFF = Date.parse("2027-09-11T14:00:00Z");

async function withClubs(): Promise<TestConvex> {
  const t = freshConvex();
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 8, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: KICKOFF });
    await ctx.db.insert("fixtures", { fixtureId: 2, gameweek: 4, homeClubId: CHELSEA.clubId, awayClubId: ARSENAL.clubId, kickoff: NEXT_SEASON_KICKOFF });
  });
  return t;
}

const sent = (t: TestConvex, ...rows: (typeof SAKA_ROW)[]) => t.mutation(internal.football.matches.footballRows.upsertPlayers, { competition: PREMIER_LEAGUE, rows });
const rowOf = (t: TestConvex, code = SAKA.playerId) => t.run((ctx) => scoutingPlayerById(ctx, code));

test("a player the football sync sends gets his row: his name and club, no positions and no totals yet", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW);
  expect(await rowOf(t)).toMatchObject({
    ...SAKA_ROW,
    positions: { starts: [], approved: [], set: [], removed: [] },
  });
  expect((await rowOf(t))?.totals).toBeUndefined();
});

test("a move to another club the sync sends moves his row with him", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW);
  await sent(t, { ...SAKA_ROW, clubId: CHELSEA.clubId });
  expect((await rowOf(t))?.clubId).toBe(CHELSEA.clubId);
});

test("one the sync stops sending is marked dropped on his row too, and unmarked when sent again", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW);
  const droppedAt = Date.UTC(2026, 10, 1);
  await t.mutation(internal.football.matches.droppedRows.markDropped, { competition: PREMIER_LEAGUE, table: "players", sentKeys: [], droppedAt, paginationOpts: { cursor: null, numItems: BATCH_SIZE } });
  expect((await rowOf(t))?.droppedAt).toBe(droppedAt);
  await sent(t, SAKA_ROW);
  expect((await rowOf(t))?.droppedAt).toBeUndefined();
});

test("his label from the positions read is copied onto his row", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW);
  await t.mutation(internal.football.feed.sportmonksPositionsSync.recordLabels, { labels: [{ playerId: SAKA.playerId, label: "Midfielder" }] });
  expect((await rowOf(t))?.positions.plLabel).toBe("Midfielder");
});

test("his season totals as his records move them are copied: the newest season's", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW);
  const move = (fixtureId: number, goals: number) =>
    t.run((ctx) => moveSeasonTotals(ctx, [{ playerId: SAKA.playerId, fixtureId, before: undefined, after: { goals_scored: goals } }]));

  await move(1, 2);
  expect((await rowOf(t))?.totals).toEqual({ season: seasonStartYear(KICKOFF), stats: { goals_scored: 2 } });
  await move(2, 1);
  expect((await rowOf(t))?.totals).toEqual({ season: seasonStartYear(NEXT_SEASON_KICKOFF), stats: { goals_scored: 1 } });
});

test("the rebuild copies every held player's row, a player who has left with his mark", async () => {
  const t = await withClubs();
  await t.run(async (ctx) => {
    await insertPlayers(ctx, [SAKA]);
    await ctx.db.insert("players", { ...GONE, droppedAt: 1 });
  });
  await t.mutation(internal.scouting.scoutingPlayers.rebuild, { cursor: null });
  expect((await rowOf(t))?.positions.set).toEqual(SAKA.positions);
  expect((await rowOf(t, GONE.playerId))?.droppedAt).toBe(1);
});

test("players held with no row at all is refused, naming the rebuild, never an empty list", async () => {
  const t = await withClubs();
  await t.run((ctx) => insertPlayers(ctx, [SAKA]));
  await expect(t.run((ctx) => checkScoutingPlayersHeld(ctx))).rejects.toThrow(SCOUTING_REBUILD_COMMAND);
  await t.mutation(internal.scouting.scoutingPlayers.rebuild, { cursor: null });
  await expect(t.run((ctx) => checkScoutingPlayersHeld(ctx))).resolves.not.toThrow();
});

/** Written onto a Scouting row by hand, so a later keep that reads it puts it right. */
const STALE_NAME = "Stale";
const stale = (t: TestConvex, code: number) =>
  t.run(async (ctx) => {
    const row = await scoutingPlayerById(ctx, code);
    await ctx.db.patch("scoutingPlayers", row!._id, { name: STALE_NAME });
  });

test("a sync sending players unchanged leaves their Scouting rows alone; one changed has just his kept (#2010)", async () => {
  const t = await withClubs();
  await sent(t, SAKA_ROW, PALMER_ROW);
  await stale(t, SAKA.playerId);
  await stale(t, PALMER.playerId);

  await sent(t, SAKA_ROW, PALMER_ROW);
  expect((await rowOf(t))?.name).toBe(STALE_NAME);
  expect((await rowOf(t, PALMER.playerId))?.name).toBe(STALE_NAME);

  await sent(t, { ...SAKA_ROW, clubId: CHELSEA.clubId }, PALMER_ROW);
  expect(await rowOf(t)).toMatchObject({ name: SAKA.name, clubId: CHELSEA.clubId });
  expect((await rowOf(t, PALMER.playerId))?.name).toBe(STALE_NAME);
});

const WRITE_METHODS: ReadonlySet<PropertyKey> = new Set(["insert", "patch", "replace", "delete"]);

/** Keeps these players' rows with every database write counted, by table. */
const keptWritesOf = (t: TestConvex, codes: number[]) =>
  t.run(async (ctx) => {
    const written: string[] = [];
    const db = new Proxy(ctx.db, {
      get(target, key) {
        const method = Reflect.get(target, key) as (...args: unknown[]) => unknown;
        if (!WRITE_METHODS.has(key)) return typeof method === "function" ? method.bind(target) : method;
        return (table: string, ...rest: unknown[]) => {
          written.push(table);
          return method.call(target, table, ...rest);
        };
      },
    });
    await keepScoutingPlayers({ ...ctx, db }, codes);
    return written;
  });

test("a keep with nothing changed writes nothing; a changed value writes just that player's row (#2010)", async () => {
  const t = await withClubs();
  await t.run((ctx) => insertPlayers(ctx, [SAKA, PALMER]));
  expect(await keptWritesOf(t, [SAKA.playerId, PALMER.playerId])).toEqual(["scoutingPlayers", "scoutingPlayers"]);

  expect(await keptWritesOf(t, [SAKA.playerId, PALMER.playerId])).toEqual([]);

  await t.run(async (ctx) => {
    const saka = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", SAKA.playerId)).unique();
    await ctx.db.patch("players", saka!._id, { clubId: CHELSEA.clubId });
  });
  expect(await keptWritesOf(t, [SAKA.playerId, PALMER.playerId])).toEqual(["scoutingPlayers"]);
  expect((await rowOf(t))?.clubId).toBe(CHELSEA.clubId);
});

test("two rows are the same whatever their fields' order, an absent field and an undefined one alike", () => {
  expect(sameValue({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1, d: undefined })).toBe(true);
  expect(sameValue({ a: 1 }, { a: 2 })).toBe(false);
  expect(sameValue({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
});

// Every write to a row the copy comes from must keep the copy in step, or Scouting shows a stale
// player with no error. These are the modules that write those tables, each calling the keep; the
// football writer writes `players` through its tables' shared upsert and drop, so it is named by
// hand, and keeps the copy through afterFootballSync.ts's afterPlayersSent and, in the drop's own
// module, afterPlayersDropped (#1581). A new writer fails here until it keeps the copy and is added.
const SOURCE_WRITERS = ["e2e/liveReads.ts", "football/clubs/wholeNames.ts", "football/matches/footballRows.ts", "football/matches/droppedRows.ts", "positions/playerPositions.ts", "stats/seasonStats.ts"];
/** A writer that keeps the copy through another module: the calls it makes, and that module. */
const KEPT_THROUGH: Record<string, { calls: RegExp; module: string }> = {
  "football/matches/footballRows.ts": { calls: /afterPlayersSent\(/, module: "football/matches/afterFootballSync.ts" },
  "football/matches/droppedRows.ts": { calls: /afterPlayersDropped\(/, module: "football/matches/afterFootballSync.ts" },
};
const SOURCE_WRITE = /\.(insert|patch|replace|delete)\(\s*"(players|playerPositions|playerSeasonStats)"/;
const convexModules = import.meta.glob<string>(["../../../convex/**/*.ts", "!../../../convex/_generated/**"], { query: "?raw", import: "default", eager: true });

test("every module that writes players, positions or season totals keeps the Scouting copy in step", () => {
  const modules = Object.entries(convexModules).map(([path, source]) => ({ path: path.replace("../../../convex/", ""), source }));
  const writers = modules.filter(({ source }) => SOURCE_WRITE.test(source)).map(({ path }) => path);
  expect(writers).toEqual(expect.arrayContaining(["positions/playerPositions.ts", "stats/seasonStats.ts"]));
  expect(writers.filter((path) => !SOURCE_WRITERS.includes(path))).toEqual([]);
  const sourceOf = (path: string) => modules.find((module) => module.path === path)?.source;
  for (const path of SOURCE_WRITERS) {
    const through = KEPT_THROUGH[path];
    if (through !== undefined) expect(sourceOf(path), `${path} must keep the copy through ${through.module}`).toMatch(through.calls);
    const keeper = through?.module ?? path;
    expect(sourceOf(keeper), `${keeper} must call keepScoutingPlayer(s)`).toMatch(/keepScoutingPlayers?\(/);
  }
});
