// Sportmonks' records through the one pair of match stats writers (S20.39, #3470): upsertLive before
// full time and upsertMatch from it on, told each match's competition. A match outside the Premier
// League writes its records and its place in the window and moves nothing that counts the Premier
// League's; a man the newest read has no stats for keeps his last read, held (S07.13, S10.12).

import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { sides } from "../../../convex/football/sportmonks/sportmonks";
import { blankGoalAssists } from "../../../convex/football/sportmonks/sportmonksAssists";
import { mapSportmonksMatch } from "../../../convex/football/sportmonks/sportmonksMatch";
import { halfTimeReached, sportmonksPlayerStats, WORKED_OUT } from "../../../convex/football/sportmonks/sportmonksPlayerStats";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/sportmonks/sportmonksStats";
import type { RawFixture } from "../../../convex/football/sportmonks/sportmonksRaw";
import { SM_STATE } from "../../../convex/football/sportmonks/sportmonksIds";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS, MINUTE_MS, seasonStartYear } from "../../../convex/shared/time";
import type { PlayerMatchRecord } from "../../../convex/stats/matchRecords";
import { addStats } from "../../../convex/stats/statTotals";
import { holdStatus } from "../../support/convex/feeds.harness";
import { GW1, KICKOFF, SAKA, SAKA_GW1, SAKA_GW2, seasonPointsLeague } from "../../support/convex/seasonPoints.harness";
import { mcCowanSent, SCOTTISH } from "../../support/convex/sportmonks.harness";
import { clockRunsTo, everyRow, pendingJobs, type TestConvex } from "../../support/convex/test.harness";
import { SM, sportmonksLiveRead } from "../../support/recorded/sportmonks.payloads";

const OLD_FIRM = { code: SM.oldFirm, gameweek: 1, homeClubCode: SM.celtic, awayClubCode: SM.rangers, kickoff: KICKOFF + HOUR_MS };
/** The recorded read, 67 minutes in, and the first at full time. */
const LIVE_READ = OLD_FIRM.kickoff + 82 * MINUTE_MS;
const FULL_TIME = OLD_FIRM.kickoff + 2 * HOUR_MS;

let t: TestConvex;
/** Ann's league, its players' Premier League records held, and the Old Firm in the Scottish league. */
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t } = await seasonPointsLeague());
  vi.setSystemTime(LIVE_READ);
  await t.run((ctx) => ctx.db.insert("fixtures", { ...OLD_FIRM, competition: SCOTTISH }));
});

/** The recorded Old Firm's records as the writers take them, `change`d first, every man who played sent. */
function oldFirm(stateId: number, change: (raw: RawFixture) => void = () => {}): PlayerMatchRecord[] {
  const raw = sportmonksLiveRead().data[0];
  raw.state_id = stateId;
  mcCowanSent(raw);
  change(raw);
  const match = mapSportmonksMatch(raw);
  const { score, men, events } = match;
  const { home, away } = sides(raw);
  return sportmonksPlayerStats({ score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(stateId), men, events, ruledAssists: blankGoalAssists(match) });
}
const live = (change?: (raw: RawFixture) => void) => oldFirm(SM_STATE.secondHalf, change);
const fullTime = (change?: (raw: RawFixture) => void) => oldFirm(SM_STATE.fullTime, change);

const kyogoUnsent = (raw: RawFixture) => void delete raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details;
const without = (player: number) => (raw: RawFixture) => void (raw.lineups = raw.lineups!.filter((man) => man.player_id !== player));
/** McCowan never came on. */
const noSubs = (raw: RawFixture) => void (raw.events = raw.events!.filter((event) => event.player_id !== SM.mcCowan));

const writeLive = (records: PlayerMatchRecord[], readAt = LIVE_READ, competition = SCOTTISH) =>
  t.mutation(internal.stats.liveStats.upsertLive, { fixtureCode: SM.oldFirm, competition, readAt, minute: 67, records });
const writeFullTime = (records: PlayerMatchRecord[], readAt = FULL_TIME, competition = SCOTTISH) =>
  t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: SM.oldFirm, competition, readAt, records });

const rowsHeld = async () =>
  new Map(
    (await t.run((ctx) => ctx.db.query("playerMatchStats").withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", SM.oldFirm)).collect())).map(
      (row): [number, Doc<"playerMatchStats">] => [row.playerCode, row],
    ),
  );
const delayedFrom = () => t.run(async (ctx) => (await ctx.db.query("livePointsDelays").unique())?.delayedFrom ?? null);
const stateHeld = () => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", SM.oldFirm)).unique())?.state ?? null);

describe("a match outside the Premier League (S20.39)", () => {
  /** Saka in the Old Firm's records too, as a man who plays in both competitions. */
  const withSaka = (records: PlayerMatchRecord[]) => [...records, { ...records[0], playerCode: SAKA.code, clubCode: SM.celtic }];
  /** The tables a match's own rows are in. */
  const ITS_OWN = ["playerMatchStats", "matchStatsStatus", "liveMatchPrints", "livePointsDelays"];
  const others = async () => Object.fromEntries(Object.entries(await everyRow(t)).filter(([table]) => !ITS_OWN.includes(table)));

  test("writes its records and its place in the window, from live to locked, and nothing else", async () => {
    // A league's live scores are held, which a Premier League match's write would ask for again.
    await t.run(async (ctx) => {
      const league = (await ctx.db.query("leagues").first())!;
      await ctx.db.insert("liveScores", { leagueId: league._id, gameweek: 1, teamIds: [], fixtureCodes: [GW1.code], teams: { kind: "unscored", reason: "none" }, vidiprinter: { kind: "unread", reason: "none" } });
    });
    const before = await others();
    const jobsBefore = (await pendingJobs(t)).length;

    expect(await writeLive(withSaka(live()))).toMatchObject({ state: "provisional", inserted: 5, thresholdSteps: null });
    expect(await writeFullTime(withSaka(fullTime()))).toMatchObject({ state: "complete" });
    const jobs = (await pendingJobs(t)).slice(jobsBefore);
    expect(jobs.map(({ name }) => name)).toEqual(["stats/matchStats:lock"]);
    await clockRunsTo(t, FULL_TIME + HOUR_MS);

    expect(await stateHeld()).toBe("locked");
    expect([...(await rowsHeld()).values()].map(({ playerCode, clubCode, competition, season, state }) => [playerCode, clubCode, competition, season, state])).toEqual([
      [SAKA.code, SM.celtic, SCOTTISH, seasonStartYear(OLD_FIRM.kickoff), "locked"],
      ...[[SM.schmeichel, SM.celtic], [SM.kyogo, SM.celtic], [SM.mcCowan, SM.celtic], [SM.tavernier, SM.rangers]].toSorted(([a], [b]) => a - b).map(([man, club]) => [man, club, SCOTTISH, seasonStartYear(OLD_FIRM.kickoff), "locked"]),
    ]);
    expect(await others()).toEqual(before);
    expect(await pendingJobs(t)).toHaveLength(jobsBefore);
  });

  test("records held from before its compact row were never in the totals, so none are taken out", async () => {
    await t.run((ctx) => ctx.db.insert("playerMatchStats", { ...live()[0], state: "provisional", competition: SCOTTISH, season: seasonStartYear(KICKOFF) }));
    await writeLive(live());
    expect((await everyRow(t)).playerSeasonStats).toEqual([]);
  });

  test("a gap filled after its lock asks no league to store and refreshes no stars", async () => {
    await writeFullTime(fullTime());
    await clockRunsTo(t, FULL_TIME + HOUR_MS);
    expect(await stateHeld()).toBe("locked");
    // Made by hand (#805): no match locks with a man not sent.
    const kyogo = (await rowsHeld()).get(SM.kyogo)!;
    await t.run((ctx) => ctx.db.patch("playerMatchStats", kyogo._id, { arrived: false }));

    expect(await writeFullTime(fullTime(), FULL_TIME + 2 * HOUR_MS)).toMatchObject({ state: "locked", changed: [SM.kyogo] });
    expect(await pendingJobs(t)).toEqual([]);
  });

  test("breaks no totals or points rebuild of a man with records in both competitions, and adds nothing to them", async () => {
    await writeFullTime(withSaka(fullTime()));
    await t.mutation(internal.stats.seasonStats.rebuild, { cursor: null });
    await clockRunsTo(t, Date.now() + MINUTE_MS);

    const { playerSeasonStats, playerSeasonPoints } = await everyRow(t);
    const his = (rows: unknown[]) => (rows as { playerCode: number; season: number; stats?: unknown }[]).filter((row) => row.playerCode === SAKA.code && row.season === seasonStartYear(KICKOFF));
    expect(his(playerSeasonStats).map(({ stats }) => stats)).toEqual([addStats(SAKA_GW1, SAKA_GW2)]);
    expect(his(playerSeasonPoints)).toHaveLength(1);
  });

  test("newer Scottish matches never hide the Premier League match that starts a missing totals rebuild", async () => {
    await holdStatus(t, GW1.code, GW1.kickoff, "complete");
    for (const code of [SM.oldFirm, SM.rangersHearts]) {
      await t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureCode: code, competition: SCOTTISH, state: "complete", fullTimeAt: GW1.kickoff + HOUR_MS, lastReadAt: GW1.kickoff + HOUR_MS }));
    }
    await t.mutation(internal.football.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [] });
    expect(await pendingJobs(t, internal.stats.seasonStats.rebuild)).toHaveLength(1);
  });
});

describe("a read thinner than the last", () => {
  test("live, a man sent with no stats keeps his last ones, held, and points are delayed until a read fills him (S07.13, S10.12)", async () => {
    await writeLive(live());
    const before = (await rowsHeld()).get(SM.kyogo)!;
    expect(before.held).toBeUndefined();

    await writeLive(live(kyogoUnsent), LIVE_READ + MINUTE_MS);
    expect((await rowsHeld()).get(SM.kyogo)).toEqual({ ...before, held: true });
    expect(await delayedFrom()).toBe(LIVE_READ + MINUTE_MS);

    // Thin again: nothing to write, and still delayed from the first.
    expect(await writeLive(live(kyogoUnsent), LIVE_READ + 2 * MINUTE_MS)).toMatchObject({ inserted: 0, updated: 0, changed: [] });
    expect(await delayedFrom()).toBe(LIVE_READ + MINUTE_MS);

    // The same stats sent at last: only the hold ends, which the compact row's print must tell.
    expect(await writeLive(live(), LIVE_READ + 3 * MINUTE_MS)).toMatchObject({ changed: [SM.kyogo] });
    expect((await rowsHeld()).get(SM.kyogo)).toEqual(before);
    expect(await delayedFrom()).toBeNull();
  });

  // S07.16: one sent with no stats has what his last read lacks worked out, so his points aren't delayed.
  test.each([
    ["sent with no stats", kyogoUnsent, 1, null],
    ["no longer named", without(SM.kyogo), undefined, FULL_TIME],
  ])("at full time, a man who played %s keeps his last read, held, and the match completes only once he is sent (S07.10, S07.13)", async (_, thin, won, delayed) => {
    await writeLive(live());
    expect(await writeFullTime(fullTime(thin))).toMatchObject({ state: "provisional" });
    const kyogo = (await rowsHeld()).get(SM.kyogo)!;
    expect(kyogo).toMatchObject({ held: true, stats: { minutes: 67, goals_scored: 2 } });
    // His result is worked out from the score, so a read that still names him gives it.
    expect(kyogo.stats[WORKED_OUT.wins]).toBe(won);
    expect(await delayedFrom()).toBe(delayed);

    expect(await writeFullTime(fullTime(), FULL_TIME + MINUTE_MS)).toMatchObject({ state: "complete" });
    expect((await rowsHeld()).get(SM.kyogo)?.held).toBeUndefined();
    expect(await delayedFrom()).toBeNull();
  });

  test("a man who played and was never sent has no last read to hold: he waits, unheld, and the match with him (S07.13)", async () => {
    const mcCowanUnsent = (raw: RawFixture) => void delete raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details;
    await writeLive(live(mcCowanUnsent));
    expect(await writeFullTime(fullTime(mcCowanUnsent))).toMatchObject({ state: "provisional" });
    const mcCowan = (await rowsHeld()).get(SM.mcCowan)!;
    expect(mcCowan).toMatchObject({ played: true, arrived: false });
    expect(mcCowan.held).toBeUndefined();
  });

  test("a man sent with no stats keeps the clean sheet his last read gave him, until his side lets one in (S10.12)", () => {
    const cleanSheetOf = (change: (raw: RawFixture) => void) => {
      const kept = oldFirm(SM_STATE.secondHalf, (raw) => (change(raw), delete raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.details));
      return kept.find(({ playerCode }) => playerCode === SM.schmeichel)!.stats[WORKED_OUT.cleanSheet];
    };
    expect(cleanSheetOf((raw) => (raw.events = raw.events!.filter((event) => event.participant_id !== SM.rangers)))).toBeUndefined();
    expect(cleanSheetOf(() => {})).toBe(0);
  });

  test("an unplayed man dropped from the bench loses his record and delays nothing, live and at full time (S07.4, S10.12)", async () => {
    await writeLive(live(noSubs));
    expect((await rowsHeld()).get(SM.mcCowan)).toMatchObject({ played: false });
    const dropped = (raw: RawFixture) => (noSubs(raw), without(SM.mcCowan)(raw));
    await writeLive(live(dropped), LIVE_READ + MINUTE_MS);
    expect((await rowsHeld()).has(SM.mcCowan)).toBe(false);
    expect(await delayedFrom()).toBeNull();
    expect((await everyRow(t)).liveMatchPrints).toMatchObject([{ prints: { length: 3 } }]);

    await writeFullTime(fullTime(noSubs));
    expect(await writeFullTime(fullTime(dropped), FULL_TIME + MINUTE_MS)).toMatchObject({ state: "complete" });
    expect((await rowsHeld()).has(SM.mcCowan)).toBe(false);
  });

  /** McCowan sent with `details`, then a read that lost them and his substitution, so it says he never came on. */
  const mcCowanWith = (details: [typeId: number, value: number][]) => (raw: RawFixture) =>
    void (raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details = details.map(([type_id, value]) => ({ type_id, data: { value } })));
  const mcCowanLost = (raw: RawFixture) => (noSubs(raw), mcCowanWith([])(raw));
  const MINUTES = SPORTMONKS_STAT_IDS.minutes;
  const PLAYED: [number, number][] = [[MINUTES, 22], [SPORTMONKS_STAT_IDS.goals_scored, 1]];

  test("a substitute who had played keeps his last read, held, when a read loses him, and the match can't lock without him (S10.12)", async () => {
    await writeLive(live(mcCowanWith(PLAYED)));
    const before = (await rowsHeld()).get(SM.mcCowan)!;
    expect(before).toMatchObject({ played: true, stats: { minutes: 22, goals_scored: 1 } });

    await writeLive(live(mcCowanLost), LIVE_READ + MINUTE_MS);
    expect((await rowsHeld()).get(SM.mcCowan)).toEqual({ ...before, held: true });
    expect(await delayedFrom()).toBe(LIVE_READ + MINUTE_MS);

    for (const readAt of [FULL_TIME, FULL_TIME + MINUTE_MS]) {
      expect(await writeFullTime(fullTime(mcCowanLost), readAt)).toMatchObject({ state: "provisional" });
      expect((await rowsHeld()).get(SM.mcCowan)).toEqual({ ...before, held: true });
    }
    expect(await delayedFrom()).toBe(LIVE_READ + MINUTE_MS);

    expect(await writeFullTime(fullTime(mcCowanWith(PLAYED)), FULL_TIME + 2 * MINUTE_MS)).toMatchObject({ state: "complete" });
    expect((await rowsHeld()).get(SM.mcCowan)?.held).toBeUndefined();
    expect(await delayedFrom()).toBeNull();
  });

  test("a read that loses only his substitution, his minutes still sent, holds him too (S10.12)", async () => {
    await writeLive(live(mcCowanWith(PLAYED)));
    const before = (await rowsHeld()).get(SM.mcCowan)!;
    expect(await writeFullTime(fullTime((raw) => (noSubs(raw), mcCowanWith(PLAYED)(raw))))).toMatchObject({ state: "provisional" });
    expect((await rowsHeld()).get(SM.mcCowan)).toEqual({ ...before, held: true });
  });

  test("any stat he did something for holds him, minutes sent or not (S10.12)", async () => {
    await writeLive(live(mcCowanWith([[SPORTMONKS_STAT_IDS.goals_scored, 1]])));
    await writeLive(live(mcCowanLost), LIVE_READ + MINUTE_MS);
    expect((await rowsHeld()).get(SM.mcCowan)).toMatchObject({ played: true, held: true, stats: { goals_scored: 1 } });
  });

  test.each<[string, [number, number][]]>([
    ["no stats", []],
    ["no minutes", [[MINUTES, 0]]],
  ])("a man first sent as on by mistake, with %s, then as never on, is taken at the newest read's word (S10.12)", async (_, details) => {
    // With no commentary: the recording's names his shot for the first goal, an assist he did do something for.
    await writeLive(live((raw) => (mcCowanWith(details)(raw), void delete raw.comments)));
    expect((await rowsHeld()).get(SM.mcCowan)).toMatchObject({ played: true });
    await writeLive(live(mcCowanLost), LIVE_READ + MINUTE_MS);
    expect((await rowsHeld()).get(SM.mcCowan)).toMatchObject({ played: false, stats: {} });
    expect(await delayedFrom()).toBeNull();
  });
});

test.each([
  ["live", (records: PlayerMatchRecord[], readAt: number) => writeLive(records, readAt)],
  ["at full time", (records: PlayerMatchRecord[], readAt: number) => writeFullTime(records, readAt)],
])("a read %s older than the last writes nothing (S10.12)", async (_, write) => {
  await write(fullTime(), FULL_TIME);
  const before = await everyRow(t);
  expect(await write(live(kyogoUnsent), FULL_TIME - MINUTE_MS)).toMatchObject({ inserted: 0, updated: 0, changed: [] });
  expect(await everyRow(t)).toEqual(before);
});

test("a Premier League bench man booked, then dropped from the sheet, takes his booking off his season (S07.4)", async () => {
  await t.run(async (ctx) => {
    const match = (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", SM.oldFirm)).unique())!;
    await ctx.db.patch("fixtures", match._id, { competition: PREMIER_LEAGUE });
  });
  const booked = fullTime(noSubs).map((record) => (record.playerCode === SM.mcCowan ? { ...record, stats: { yellow_cards: 1 } } : record));
  const bookings = async () => ((await everyRow(t)).playerSeasonStats as Doc<"playerSeasonStats">[]).find((row) => row.playerCode === SM.mcCowan)?.stats.yellow_cards ?? 0;
  await writeFullTime(booked, FULL_TIME, PREMIER_LEAGUE);
  expect(await bookings()).toBe(1);

  await writeFullTime(booked.filter(({ playerCode }) => playerCode !== SM.mcCowan), FULL_TIME + MINUTE_MS, PREMIER_LEAGUE);
  expect(await bookings()).toBe(0);
});

test("a starter whose place in the formation comes after his stats has it kept, and a read without it never takes it away (S14.8)", async () => {
  const noPlaces = (raw: RawFixture) => raw.lineups!.forEach((man) => { man.formation_field = null; });
  const inFull = (raw: RawFixture) => { noSubs(raw); };
  const placeOf = async () => (await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).find(({ fixtureCode, playerCode }) => fixtureCode === SM.oldFirm && playerCode === SM.kyogo)!.formationPlace;
  const read = (change: (raw: RawFixture) => void, minutes: number) =>
    t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: SM.oldFirm, competition: SCOTTISH, readAt: FULL_TIME + minutes * MINUTE_MS, records: fullTime((raw) => { inFull(raw); change(raw); }) });
  const placed = fullTime(inFull).find(({ playerCode }) => playerCode === SM.kyogo)!.formationPlace;
  expect(placed).toBeDefined();

  await read(noPlaces, 0);
  expect(await placeOf()).toBeUndefined();
  await read(() => {}, 1);
  expect(await placeOf()).toEqual(placed);
  await read((raw) => { noPlaces(raw); raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find(({ type_id }) => type_id === SPORTMONKS_STAT_IDS.minutes)!.data!.value = 66; }, 2);
  expect(await placeOf()).toEqual(placed);
});
