// The live tick's writes compared before they're made (#2000, part of #1995's database I/O cuts):
// a read that changes nothing writes no match row and no man's stats again. What the tick stores
// and when it fails: sportmonksPlayerStats.test.ts and sportmonksSync.test.ts.

import { expect, test, vi } from "vitest";
import type { DefaultFunctionArgs, RegisteredMutation } from "convex/server";
import { internal } from "../../../../convex/_generated/api";
import type { MutationCtx } from "../../../../convex/_generated/server";
import { sides } from "../../../../convex/football/sportmonks/sportmonks";
import { writeMatch, writePlayerStats } from "../../../../convex/football/sportmonks/sportmonksLive";
import { LIVE_WINDOW_MS } from "../../../../convex/shared/dueMatches";
import { upsertScore } from "../../../../convex/football/matchScores";
import { blankGoalAssists } from "../../../../convex/football/sportmonks/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/sportmonks/sportmonksAssistRule";
import { mapSportmonksMatch } from "../../../../convex/football/sportmonks/sportmonksMatch";
import type { RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { halfTimeReached, sportmonksPlayerStats } from "../../../../convex/football/sportmonks/sportmonksPlayerStats";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";
import { fullTimeRead, SCOTTISH, sync, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();

const READ_AT = Date.parse("2026-11-14T15:30:00Z");
const MINUTE = 60_000;
const live = internal.football.sportmonks.sportmonksLive;

/** How many rows `mutation` writes when run on `t`'s data with `args`: its handler run on a
 *  database that counts each insert, patch, replace and delete. */
async function writesOf<Args extends DefaultFunctionArgs>(t: TestConvex, mutation: RegisteredMutation<"internal", Args, unknown>, args: Args): Promise<number> {
  // Convex keeps a registered function's handler on it, untyped.
  const { _handler } = mutation as unknown as { _handler: (ctx: MutationCtx, args: Args) => Promise<unknown> };
  const writing = new Set(["insert", "patch", "replace", "delete"]);
  return t.run(async (ctx) => {
    let writes = 0;
    const db = new Proxy(ctx.db, {
      get: (target, field) => {
        if (typeof field === "string" && writing.has(field)) writes += 1;
        const value: unknown = Reflect.get(target, field);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    await _handler({ ...ctx, db }, args);
    return writes;
  });
}

test("a live read that changes nothing writes no match row and no man's stats again; one that does writes only what it changed", async () => {
  const t = freshConvex();
  await sync(t);
  const raw = sportmonksLiveRead().data[0];
  const match = mapSportmonksMatch(raw);
  const { score, men, events } = match;
  const ruledAssists = blankGoalAssists(match);
  const { home, away } = sides(raw);
  const records = sportmonksPlayerStats({ score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(raw.state_id), men, events });
  await t.mutation(live.writeMatch, { competition: SCOTTISH, score, men, events, ruledAssists, readAt: READ_AT });
  await t.mutation(live.writePlayerStats, { fixtureCode: SM.oldFirm, records });

  // The same read a minute on: the score, the match row and every man's stats left as they were.
  expect(await writesOf(t, writeMatch, { competition: SCOTTISH, score, men, events, ruledAssists, readAt: READ_AT + MINUTE })).toBe(0);
  expect(await writesOf(t, writePlayerStats, { fixtureCode: SM.oldFirm, records })).toBe(0);
  const [stored] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  expect(stored.readAt).toBe(READ_AT);

  // One man's stats moved: his row alone is written. An event gone: the match row is rewritten.
  const moved = records.map((record, index) => (index === 0 ? { ...record, played: !record.played } : record));
  expect(await writesOf(t, writePlayerStats, { fixtureCode: SM.oldFirm, records: moved })).toBe(1);
  expect(await writesOf(t, writeMatch, { competition: SCOTTISH, score, men, events: events.slice(1), ruledAssists, readAt: READ_AT + 2 * MINUTE })).toBe(1);
  const [rewritten] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  expect(rewritten).toMatchObject({ events: events.slice(1), readAt: READ_AT + 2 * MINUTE });
});

test("S24.14: the live tick stores each goal Sportmonks sent with no assister, ruled, and a re-read rewrites them", async () => {
  const t = freshConvex();
  await sync(t);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(sportmonksLiveRead())));
  await t.action(live.tick, {});
  // The Old Firm's three goals all came with no assister: Kyogo's rebound off McCowan's saved shot
  // is dubious (S24.4), Kyogo's header has no line to read (dubious), and Tavernier won and took
  // his own penalty (S24.10, settled).
  const [match] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  expect(match.ruledAssists).toEqual([
    { eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.rebound, settled: false },
    { eventId: 506, assisterId: null, rule: ASSIST_RULE.none, settled: false },
    { eventId: 504, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true },
  ]);

  // Sportmonks fills in the rebound's assister: that goal is ruled no more (S24.2).
  const filled = sportmonksLiveRead();
  filled.data[0].events!.find((event) => event.id === 502)!.related_player_id = SM.mcCowan;
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(filled)));
  await t.action(live.tick, {});
  const [reread] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  expect(reread.ruledAssists?.map(({ eventId }) => eventId)).toEqual([506, 504]);
});

test("#1422: a played round is read once, after the live tick's window, for the points comparison", async () => {
  const t = freshConvex();
  await sync(t);
  const fixture = await t.run((ctx) => ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", SM.oldFirm)).unique());
  const { competition, gameweek } = fixture!;
  const round = await t.query(live.roundMatches, { competition: competition!, gameweek: gameweek! });
  expect(round).toContain(SM.oldFirm);
  const held = await t.run((ctx) => ctx.db.query("fixtures").collect());
  expect(round).toEqual(held.filter((match) => match.gameweek === gameweek).map(({ code }) => code));

  // A week on, the live tick has long stopped reading the match; the round read still reads it.
  vi.setSystemTime(Date.now() + 7 * 24 * 60 * MINUTE);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(sportmonksLiveRead())));
  const outcomes = await t.action(live.readRound, { competition: competition!, gameweek: gameweek! });
  expect(outcomes).toContainEqual({ fixtureCode: SM.oldFirm, ok: true });
  const stats = await t.run((ctx) => ctx.db.query("sportmonksPlayerMatchStats").collect());
  expect(stats.some(({ fixtureCode }) => fixtureCode === SM.oldFirm)).toBe(true);

  await expect(t.action(live.readRound, { competition: competition!, gameweek: 999 })).rejects.toThrow("holds no matches in gameweek 999");
});

// The read that finds full time can come before Sportmonks has sent everything (S07.10, S07.13):
// the match is read on until every man who played has his stats.
const answers = (read: ReturnType<typeof sportmonksLiveRead>) => {
  const fetch = vi.fn(async () => Response.json(read));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const statStates = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("sportmonksPlayerMatchStats").collect()).map(({ state }) => state));
const mcCowanUnsent = (raw: RawFixture) => {
  raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details = [];
};
const missingGoal = (raw: RawFixture) => {
  raw.events = raw.events!.filter((event) => event.id !== 504);
};
const EVERY_MAN_COMPLETE = Array(4).fill("complete");

test.each([
  ["whose goals don't add up to its score yet", missingGoal],
  ["with a man who played not sent yet", mcCowanUnsent],
])("S07.13: a full-time read %s is filled by the next tick, the match's last", async (_, change) => {
  silenceConsoleError();
  const t = freshConvex();
  await sync(t);
  answers(sportmonksLiveRead());
  await t.action(live.tick, {});
  answers(fullTimeRead(change));
  await t.action(live.tick, {});
  expect(await statStates(t)).not.toContain("complete");

  answers(fullTimeRead());
  await t.action(live.tick, {});
  expect(await statStates(t)).toEqual(EVERY_MAN_COMPLETE);
  const after = answers(fullTimeRead());
  await t.action(live.tick, {});
  expect(after).not.toHaveBeenCalled();
});

test("S07.10: a match the six-hourly read finds at full time first still has its players' stats read", async () => {
  const t = freshConvex();
  await sync(t);
  const { score } = mapSportmonksMatch(fullTimeRead().data[0]);
  await t.run((ctx) => upsertScore(ctx, { ...score, feed: "sportmonks", competition: SCOTTISH, readAt: Date.now() }));
  answers(fullTimeRead());
  await t.action(live.tick, {});
  expect(await statStates(t)).toEqual(EVERY_MAN_COMPLETE);
});

test("a full-time match whose stats never come is read no longer than the live window", async () => {
  const t = freshConvex();
  await sync(t);
  answers(fullTimeRead(mcCowanUnsent));
  await t.action(live.tick, {});
  const [{ kickoff }] = await t.query(live.live, { now: Date.now() });
  expect(await t.query(live.live, { now: kickoff + LIVE_WINDOW_MS - 1 })).toEqual([{ fixtureCode: SM.oldFirm, kickoff, competition: SCOTTISH }]);
  expect(await t.query(live.live, { now: kickoff + LIVE_WINDOW_MS })).toEqual([]);
});
