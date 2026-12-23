// The live tick's writes compared before they're made (#2000, part of #1995's database I/O cuts):
// a read that changes nothing writes no match row and no man's stats again; and each match's stats
// taken from live to full time (S20.39, #3470). What the tick stores
// and when it fails: sportmonksPlayerStats.test.ts and sportmonksSync.test.ts.

import { describe, expect, test, vi } from "vitest";
import type { DefaultFunctionArgs, RegisteredMutation } from "convex/server";
import { internal } from "../../../../convex/_generated/api";
import type { MutationCtx } from "../../../../convex/_generated/server";
import { sides } from "../../../../convex/football/sportmonks/sportmonks";
import { PLAYER_STATS_FAILED, writeMatch } from "../../../../convex/football/sportmonks/sportmonksLive";
import { upsertLive } from "../../../../convex/stats/liveStats";
import { LIVE_WINDOW_MS } from "../../../../convex/shared/dueMatches";
import { scoreOf, upsertScore } from "../../../../convex/football/matchScores";
import { blankGoalAssists } from "../../../../convex/football/sportmonks/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/sportmonks/sportmonksAssistRule";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/sportmonks/sportmonksStats";
import { mapSportmonksMatch } from "../../../../convex/football/sportmonks/sportmonksMatch";
import { SM_STATE, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { halfTimeReached, sportmonksPlayerStats } from "../../../../convex/football/sportmonks/sportmonksPlayerStats";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";
import { fullTimeRead, SCOTTISH, sync, ticks, useSportmonks } from "../../../support/convex/sportmonks.harness";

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
  const records = sportmonksPlayerStats({ score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(raw.state_id), men, events, ruledAssists });
  await t.mutation(live.writeMatch, { competition: SCOTTISH, score, men, events, ruledAssists, commentary: true, readAt: READ_AT });
  const stats = { fixtureCode: SM.oldFirm, competition: SCOTTISH, minute: score.minutes, records };
  await t.mutation(internal.stats.liveStats.upsertLive, { ...stats, readAt: READ_AT });

  // The same read a minute on: the score, the match row and every man's stats left as they were,
  // the stats' one write their compact row's newest read (#2006).
  expect(await writesOf(t, writeMatch, { competition: SCOTTISH, score, men, events, ruledAssists, commentary: true, readAt: READ_AT + MINUTE })).toBe(0);
  expect(await writesOf(t, upsertLive, { ...stats, readAt: READ_AT + MINUTE })).toBe(1);
  const [stored] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  expect(stored.readAt).toBe(READ_AT);

  // One man's stats moved: his row alone is written, beside the compact row. An event gone: the match row is rewritten.
  const moved = records.map((record, index) => (index === 0 ? { ...record, played: !record.played } : record));
  expect(await writesOf(t, upsertLive, { ...stats, records: moved, readAt: READ_AT + 2 * MINUTE })).toBe(2);
  expect(await writesOf(t, writeMatch, { competition: SCOTTISH, score, men, events: events.slice(1), ruledAssists, commentary: true, readAt: READ_AT + 2 * MINUTE })).toBe(1);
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

test("S24.2: a goal the live tick gave a man from his stats stays his when his side score another with no assister", async () => {
  const t = freshConvex();
  await sync(t);
  const tickOn = async (edit: (raw: RawFixture) => void) => {
    const read = sportmonksLiveRead();
    read.data[0].lineups!.find((man) => man.player_id === SM.schmeichel)!.details!.push({ type_id: SPORTMONKS_STAT_IDS.assists, data: { value: 1 } });
    edit(read.data[0]);
    answers(read);
    await t.action(live.tick, {});
    const [match] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
    const assists = await t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).filter(({ stats }) => stats.assists).map(({ playerCode, stats }) => [playerCode, stats.assists]));
    return { first: match.ruledAssists!.find(({ eventId }) => eventId === 502), assists };
  };
  const his = { first: { eventId: 502, assisterId: SM.schmeichel, rule: ASSIST_RULE.statsAssist, settled: true }, assists: [[SM.schmeichel, 1]] };
  expect(await tickOn((raw) => void (raw.events = raw.events!.filter(({ id }) => id !== 506 && id !== 504)))).toEqual(his);
  // Celtic's second goal comes: the commentary would now give McCowan the first, already Schmeichel's.
  expect(await tickOn(() => undefined)).toEqual(his);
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
  const stats = await t.run((ctx) => ctx.db.query("playerMatchStats").collect());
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
const statStates = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).map(({ state }) => state));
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
  const matchesAt = async (now: number) => (await t.query(live.live, { now })).matches;
  const [{ kickoff }] = await matchesAt(Date.now());
  expect(await matchesAt(kickoff + LIVE_WINDOW_MS - 1)).toMatchObject([{ fixtureCode: SM.oldFirm, kickoff, competition: SCOTTISH }]);
  expect(await matchesAt(kickoff + LIVE_WINDOW_MS)).toEqual([]);
});

describe("S20.39: the live tick writes each man's stats to the site's one table", () => {
  const men = (t: TestConvex) => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
  const statusHeld = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").collect()).map(({ fixtureCode, competition, state }) => ({ fixtureCode, competition, state })));

  test("the recorded match goes live to full time, each row its competition's, and is counted at full time", async () => {
    const t = freshConvex();
    await sync(t);
    answers(sportmonksLiveRead());
    await t.action(live.tick, {});
    expect((await men(t)).map(({ playerCode, clubCode, competition, state }) => [playerCode, clubCode, competition, state])).toEqual([
      [SM.schmeichel, SM.celtic, SCOTTISH, "provisional"],
      [SM.kyogo, SM.celtic, SCOTTISH, "provisional"],
      [SM.mcCowan, SM.celtic, SCOTTISH, "provisional"],
      [SM.tavernier, SM.rangers, SCOTTISH, "provisional"],
    ]);
    expect((await men(t)).find(({ playerCode }) => playerCode === SM.kyogo)?.stats).toMatchObject({ minutes: 67, goals_scored: 2 });
    // Live, it has its compact row and no place in the stats window yet (#2006).
    expect(await statusHeld(t)).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("liveMatchPrints").collect())).toMatchObject([{ fixtureCode: SM.oldFirm }]);

    vi.setSystemTime(Date.now() + MINUTE);
    answers(fullTimeRead());
    await t.action(live.tick, {});
    expect(await statusHeld(t)).toEqual([{ fixtureCode: SM.oldFirm, competition: SCOTTISH, state: "complete" }]);
    expect(await t.run((ctx) => ctx.db.query("liveMatchPrints").collect())).toEqual([]);
    const kyogo = (await men(t)).find(({ playerCode }) => playerCode === SM.kyogo)!;
    expect(kyogo).toMatchObject({ competition: SCOTTISH, state: "complete", stats: { goals_scored: 2, wins: 1, winning_goal: 1 } });
  });

  test("a full-time write that failed is tried again the next tick", async () => {
    silenceConsoleError();
    const t = freshConvex();
    await sync(t);
    answers(sportmonksLiveRead());
    await t.action(live.tick, {});
    // A second compact row for the match, so its write throws; the score is written before it.
    const doubled = await t.run((ctx) => ctx.db.insert("liveMatchPrints", { fixtureCode: SM.oldFirm, prints: [] }));
    answers(fullTimeRead());
    await t.action(live.tick, {});
    expect(await t.run(async (ctx) => (await scoreOf(ctx, SM.oldFirm))?.state)).toBe("fullTime");
    expect(await statusHeld(t)).toEqual([]);
    expect((await ticks(t)).at(-1)?.outcome).toMatchObject({ ok: true, matches: [{ fixtureCode: SM.oldFirm, ok: false, error: expect.stringContaining(PLAYER_STATS_FAILED) }] });

    await t.run((ctx) => ctx.db.delete("liveMatchPrints", doubled));
    await t.action(live.tick, {});
    expect(await statStates(t)).toEqual(EVERY_MAN_COMPLETE);
  });

  test("a match Sportmonks has yet to start, past its kickoff time, writes no man's stats though its lineups are out", async () => {
    const t = freshConvex();
    await sync(t);
    const late = sportmonksLiveRead();
    Object.assign(late.data[0], { state_id: SM_STATE.notStarted, events: [] });
    answers(late);
    await t.action(live.tick, {});
    expect((await ticks(t)).at(-1)?.outcome).toEqual({ ok: true, matches: [{ fixtureCode: SM.oldFirm, ok: true }] });
    expect((await t.run((ctx) => ctx.db.query("sportmonksMatches").unique()))?.men).toHaveLength(4);
    expect(await men(t)).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("liveMatchPrints").collect())).toEqual([]);
    expect(await statusHeld(t)).toEqual([]);
  });

  test("one match whose stats can't be worked out never stops the others", async () => {
    silenceConsoleError();
    const t = freshConvex();
    await sync(t);
    // Hearts v Celtic kicks off with the Old Firm, read first and a goal short of its score.
    await t.run(async (ctx) => {
      const held = (await ctx.db.query("fixtures").collect()).filter(({ code }) => code === SM.oldFirm || code === SM.heartsCeltic);
      const { kickoff } = held.find(({ code }) => code === SM.oldFirm)!;
      await ctx.db.patch("fixtures", held.find(({ code }) => code === SM.heartsCeltic)!._id, { kickoff: kickoff! - MINUTE });
    });
    const [broken] = fullTimeRead(missingGoal).data;
    answers({ data: [{ ...broken, id: SM.heartsCeltic }, ...fullTimeRead().data] });
    await t.action(live.tick, {});
    expect((await ticks(t)).at(-1)?.outcome).toMatchObject({ ok: true, matches: [{ fixtureCode: SM.heartsCeltic, ok: false }, { fixtureCode: SM.oldFirm, ok: true }] });
    expect(await statusHeld(t)).toEqual([{ fixtureCode: SM.oldFirm, competition: SCOTTISH, state: "complete" }]);
  });
});
