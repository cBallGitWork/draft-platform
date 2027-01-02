// The team sheets before kickoff (#1426, #2807; spec/10, The match page: "From the lineups, about an
// hour before kickoff"): in the hour before a Premier League match Sportmonks' live tick reads its
// line-ups and keeps both sides' men, one row a match, only once Sportmonks marks them confirmed. A
// later read that changes them replaces them; one with nobody named, or that fails, leaves them. The
// match is the recorded Celtic v Kilmarnock, sent as the Premier League's and yet to kick off, with
// the metadata as Sportmonks sends it (read on 22 Dec 2026; none is recorded in the repo).

import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { liveFixturesUrl, teamSheetsUrl } from "../../../../convex/football/feed/sportmonksUrls";
import { LINEUP_BENCH, LINEUP_STARTER, METADATA, SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { dueSheetsAt } from "../../../../convex/football/feed/sportmonksTeamSheets";
import { TIMED_JOBS_SETTING } from "../../../../convex/outbound/deploymentSettings";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { outcomesOf } from "../../../support/convex/feeds.harness";
import { insertClubs } from "../../../support/convex/footballRows.harness";
import { actingAs, ANN, freshLeague } from "../../../support/convex/leagues.harness";
import { PREMIER_LEAGUE, premierLeagueOn, REFUSED, SCOTTISH, stubSportmonks, ticks, TOKEN, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { pendingJobs, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, SM_REAL, sportmonksLiveRead, sportmonksRealLiveRead } from "../../../support/recorded/sportmonks.payloads";

useSportmonks();

const { tick } = internal.football.feed.sportmonksLive;
const SM_MATCH = SM_REAL.celticKilmarnock;
const SM_KICKOFF = Date.parse("2026-11-08T16:00:00Z");
const SHEETS_OPEN = SM_KICKOFF - LINEUPS_OUT_BEFORE_KICKOFF_MS;
const FORMATION = "4-2-3-1";
/** Both sides' right backs and left backs in the recording: Celtic's right back is sent in his
 *  line's first column, Kilmarnock's in its last. */
const DONOVAN = SM_REAL.donovan;
const TIERNEY = 172960;
const BRANDON = 586850;
const SCHJONNING_LARSEN = 19642679;

/** The match as Sportmonks sends it before kickoff, its line-ups confirmed unless `confirmed` says
 *  otherwise, then changed by `change`. */
function beforeKickoff({ confirmed = true, change = () => {} }: { confirmed?: boolean | null; change?: (raw: RawFixture) => void } = {}): RawFixture {
  const [raw] = sportmonksRealLiveRead().data;
  for (const man of raw.lineups!) delete man.details;
  const { id, round_id, starting_at, participants, lineups } = raw;
  const read: RawFixture = {
    id, round_id, starting_at, participants, lineups,
    state_id: SM_STATE.notStarted,
    metadata: [
      { type_id: METADATA.formation, values: { home: FORMATION, away: FORMATION } },
      ...(confirmed === null ? [] : [{ type_id: METADATA.lineupConfirmed, values: { confirmed } }]),
    ],
  };
  change(read);
  return read;
}

const hold = (t: TestConvex, code: number, kickoff: number | null, competition: number | undefined) =>
  t.run((ctx) => ctx.db.insert("fixtures", { fixtureId: code, gameweek: 13, homeClubId: SM_REAL.celtic, awayClubId: SM_REAL.kilmarnock, kickoff, competition }));

let t: TestConvex;
let leagueId: Awaited<ReturnType<typeof freshLeague>>["leagueId"];
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  vi.setSystemTime(SHEETS_OPEN);
  await premierLeagueOn(t);
  await hold(t, SM_MATCH, SM_KICKOFF, PREMIER_LEAGUE);
  await t.run(async (ctx) => {
    await insertClubs(ctx, [
      { clubId: SM_REAL.celtic, name: "Celtic", shortName: "CEL" },
      { clubId: SM_REAL.kilmarnock, name: "Kilmarnock", shortName: "KIL" },
    ].map((club) => ({ ...club, competition: PREMIER_LEAGUE })));
    for (const { player_id, team_id, player_name } of sportmonksRealLiveRead().data[0].lineups!) {
      await ctx.db.insert("players", { playerId: player_id!, name: player_name!, fullName: player_name!, clubId: team_id, competition: PREMIER_LEAGUE });
    }
  });
});

/** One tick at `time`, Sportmonks answering `bodies` by URL and 403 to any other. */
async function smTickAt(time: number, bodies: Record<string, RawFixture[]>) {
  vi.setSystemTime(time);
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    expect((init?.headers as Record<string, string>).Authorization).toBe(TOKEN);
    return url in bodies ? Response.json({ data: bodies[url] }) : Response.json({ message: REFUSED }, { status: 403 });
  });
  stubSportmonks(fetch);
  await t.action(tick, {});
  return fetch.mock.calls.map(([url]) => url);
}
const sheetsTick = (time: number, raw: RawFixture) => smTickAt(time, { [teamSheetsUrl([SM_MATCH])]: [raw] });
const sheetsHeld = () => t.run((ctx) => ctx.db.query("matchTeamSheets").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM_MATCH)).unique());
const heldMan = async (playerId: number) => (await sheetsHeld())!.men.find((man) => man.playerId === playerId);
const dueAt = (now: number) => t.run(async (ctx) => (await dueSheetsAt(ctx, now)).map(({ fixtureId }) => fixtureId));

test("a Premier League match's sheets are due from an hour before its kickoff until it kicks off, and not a minute either side", async () => {
  expect(await dueAt(SHEETS_OPEN - MINUTE_MS)).toEqual([]);
  expect(await dueAt(SHEETS_OPEN)).toEqual([SM_MATCH]);
  expect(await dueAt(SM_KICKOFF - MINUTE_MS)).toEqual([SM_MATCH]);
  expect(await dueAt(SM_KICKOFF)).toEqual([]);
});

test("no sheets are due for a dropped match, one with no date, one on FPL's code, Scotland's, or any while the Premier League is off", async () => {
  const change = (fields: { droppedAt?: number; kickoff?: number | null; competition?: number }) =>
    t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, fields));
  await change({ droppedAt: SHEETS_OPEN });
  expect(await dueAt(SHEETS_OPEN)).toEqual([]);
  await change({ droppedAt: undefined, kickoff: null });
  expect(await dueAt(SHEETS_OPEN)).toEqual([]);
  await change({ kickoff: SM_KICKOFF, competition: undefined });
  expect(await dueAt(SHEETS_OPEN)).toEqual([]);
  await change({ competition: SCOTTISH });
  expect(await dueAt(SHEETS_OPEN)).toEqual([]);
  await change({ competition: PREMIER_LEAGUE });
  expect(await dueAt(SHEETS_OPEN)).toEqual([SM_MATCH]);

  await t.run(async (ctx) => {
    const league = (await ctx.db.query("sportmonksCompetitions").collect()).find(({ competition }) => competition === PREMIER_LEAGUE)!;
    await ctx.db.patch("sportmonksCompetitions", league._id, { on: false });
  });
  expect(await dueAt(SHEETS_OPEN)).toEqual([]);
});

test.each([["marked unconfirmed", false], ["not marked at all", null]])("#2807: line-ups %s keep nothing and are no failure, and the same ones are kept once confirmed", async (_name, confirmed) => {
  await sheetsTick(SHEETS_OPEN, beforeKickoff({ confirmed }));
  expect(await sheetsHeld()).toBeNull();
  const ok = { ok: true, matches: [{ fixtureId: SM_MATCH, ok: true }] };
  expect(await outcomesOf(t, "teamSheets")).toEqual([ok]);

  await sheetsTick(SHEETS_OPEN + MINUTE_MS, beforeKickoff());
  expect((await sheetsHeld())!.men.filter((man) => man.started)).toHaveLength(22);
  expect(await outcomesOf(t, "teamSheets")).toEqual([ok, ok]);
});

test("a tick in the hour reads the sheets alone, in one call, and writes no score, stats or live row; the same line-ups again, their rows in another order, leave the row as it was", async () => {
  expect(await sheetsTick(SHEETS_OPEN, beforeKickoff())).toEqual([teamSheetsUrl([SM_MATCH])]);
  const first = await sheetsHeld();
  expect(first!.men).toHaveLength(40);
  expect(await ticks(t)).toEqual([]);
  expect(await t.run(async (ctx) => [await ctx.db.query("matchScores").collect(), await ctx.db.query("playerMatchStats").collect()])).toEqual([[], []]);

  await sheetsTick(SHEETS_OPEN + MINUTE_MS, beforeKickoff({ change: (raw) => void raw.lineups!.reverse() }));
  expect(await sheetsHeld()).toEqual(first);
});

test("a late change replaces the held men; a later read naming nobody, or no longer confirmed, leaves them", async () => {
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  const isOnBench = (raw: RawFixture) => raw.lineups!.find((man) => man.team_id === SM_REAL.celtic && man.type_id === LINEUP_BENCH)!;
  const cameIn = isOnBench(beforeKickoff()).player_id!;
  // Donovan is hurt in the warm-up and a man on the bench takes his place.
  await sheetsTick(SHEETS_OPEN + MINUTE_MS, beforeKickoff({
    change: (raw) => {
      const [out, into] = [raw.lineups!.find((man) => man.player_id === DONOVAN)!, isOnBench(raw)];
      Object.assign(into, { type_id: LINEUP_STARTER, formation_field: out.formation_field, formation_position: out.formation_position });
      Object.assign(out, { type_id: LINEUP_BENCH, formation_field: null, formation_position: null });
    },
  }));
  const place = { formation: FORMATION, line: 1, place: 0 };
  expect(await heldMan(cameIn)).toEqual({ playerId: cameIn, started: true, formationPlace: place });
  expect(await heldMan(DONOVAN)).toEqual({ playerId: DONOVAN, started: false });

  const changed = await sheetsHeld();
  await sheetsTick(SHEETS_OPEN + 2 * MINUTE_MS, beforeKickoff({ change: (raw) => void (raw.lineups = []) }));
  await sheetsTick(SHEETS_OPEN + 3 * MINUTE_MS, beforeKickoff({ confirmed: false }));
  expect(await sheetsHeld()).toEqual(changed);
});

test("S10.9: each starter stands on the match page's pitch in his place from his own side's right, whichever way Sportmonks counts that side's columns", async () => {
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  const page = (await (await actingAs(t, ANN)).query(api.match.matchPage.ofMatch, { leagueId, fixtureId: SM_MATCH }))!;
  const backs = [DONOVAN, TIERNEY, BRANDON, SCHJONNING_LARSEN].map((code) => {
    const { side, formationPlace } = page.men.find((man) => man.playerId === code)!;
    return { side, formationPlace };
  });
  const at = (place: number) => ({ formation: FORMATION, line: 1, place });
  expect(backs).toEqual([
    { side: "home", formationPlace: at(0) },
    { side: "home", formationPlace: at(3) },
    { side: "away", formationPlace: at(0) },
    { side: "away", formationPlace: at(3) },
  ]);
  for (const side of ["home", "away"]) {
    const lines = page.men.filter((man) => man.side === side && man.started).map((man) => man.formationPlace!.line);
    expect([0, 1, 2, 3, 4].map((line) => lines.filter((each) => each === line).length)).toEqual([1, 4, 2, 3, 1]);
  }
  expect(page.men.filter((man) => !man.started).every((man) => man.formationPlace === null)).toBe(true);
});

test("S10.13: a side sent with no formation keeps its men, off the pitch", async () => {
  await sheetsTick(SHEETS_OPEN, beforeKickoff({ change: (raw) => void (raw.metadata![0].values = { home: FORMATION, away: null }) }));
  expect(await heldMan(DONOVAN)).toMatchObject({ started: true, formationPlace: { formation: FORMATION } });
  expect(await heldMan(BRANDON)).toEqual({ playerId: BRANDON, started: true });
});

const donovanHeld = () => t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", DONOVAN)).unique());
/** Donovan as an academy man: in no squad Sportmonks has sent, so not held. */
const forgetDonovan = () => t.run(async (ctx) => ctx.db.delete("players", (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", DONOVAN)).unique())!._id));
const { upsertPlayers } = internal.football.matches.footballRows;
const { markDropped } = internal.football.matches.droppedRows;
/** The six-hourly read at `droppedAt`, whose squads name nobody held. */
const squadsWithoutHim = (droppedAt: number) =>
  t.mutation(markDropped, { table: "players", competition: PREMIER_LEAGUE, sentKeys: [], droppedAt, paginationOpts: { cursor: null, numItems: 100 } });

test("S20.52: a man the line-ups name whom no squad has sent is held at his club, on the sheets with his team-mates and in Scouting", async () => {
  await forgetDonovan();
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  const { player_name, jersey_number } = beforeKickoff().lineups!.find((man) => man.player_id === DONOVAN)!;
  expect(await donovanHeld()).toMatchObject({ name: player_name, fullName: player_name, clubNumber: jersey_number, clubId: SM_REAL.celtic, competition: PREMIER_LEAGUE, availability: "available" });
  expect((await sheetsHeld())!.men).toHaveLength(40);
  expect(await heldMan(DONOVAN)).toMatchObject({ started: true });
  expect(await t.run(async (ctx) => (await ctx.db.query("scoutingPlayers").collect()).map(({ playerId }) => playerId))).toEqual([DONOVAN]);
});

test("S20.52: squads that still leave him out keep him until the season ends, and one that sends him later makes him like any other", async () => {
  await forgetDonovan();
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  await squadsWithoutHim(SM_KICKOFF);
  expect((await donovanHeld())!.droppedAt).toBeUndefined();
  // A man the squads had sent goes as ever.
  expect((await t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", TIERNEY)).unique()))!.droppedAt).toBe(SM_KICKOFF);

  const nextSeason = Date.parse("2027-07-01T06:00:00Z");
  await squadsWithoutHim(nextSeason);
  expect((await donovanHeld())!.droppedAt).toBe(nextSeason);

  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ playerId: DONOVAN, name: "C. Donovan", fullName: "Colby Donovan", clubId: SM_REAL.celtic }] });
  const sent = (await donovanHeld())!;
  expect(sent).toMatchObject({ name: "C. Donovan" });
  expect([sent.droppedAt, sent.lineupSeason]).toEqual([undefined, undefined]);
});

test("S20.52: a man the last read left out, then named on his match's sheets, is still current two reads later (#4758)", async () => {
  const read = (droppedAt: number) =>
    t.mutation(markDropped, { table: "players", competition: PREMIER_LEAGUE, sentKeys: [], droppedAt, secondReadDecides: true, paginationOpts: { cursor: null, numItems: 100 } });
  await read(SHEETS_OPEN - 60 * MINUTE_MS);
  expect((await donovanHeld())!.unsentAt).toBeDefined();
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  await read(SM_KICKOFF + 3 * 60 * MINUTE_MS);
  await read(SM_KICKOFF + 9 * 60 * MINUTE_MS);
  const kept = (await donovanHeld())!;
  // Still current, so nothing for him ends and no letter goes: those follow only his being marked gone.
  expect([kept.droppedAt, kept.unsentAt, kept.lineupSeason]).toEqual([undefined, undefined, 2026]);
});

test("S20.52: a man who had left the league, named in a line-up, is back in his own row at the club he is named for", async () => {
  const before = (await donovanHeld())!;
  await t.run((ctx) => ctx.db.patch("players", before._id, { droppedAt: 1, clubId: SM_REAL.kilmarnock, fullName: "Colby Donovan", photo: "https://example.test/donovan.png" }));
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  const back = (await donovanHeld())!;
  expect(back).toMatchObject({ _id: before._id, clubId: SM_REAL.celtic, fullName: "Colby Donovan", photo: "https://example.test/donovan.png" });
  expect(back.droppedAt).toBeUndefined();
});

test("S20.52: a match whose sheets were never read holds him at its first read once it is being played", async () => {
  await forgetDonovan();
  const live = sportmonksRealLiveRead().data[0];
  live.state_id = SM_STATE.firstHalf;
  await smTickAt(SM_KICKOFF + MINUTE_MS, { [liveFixturesUrl([SM_MATCH])]: [live] });
  expect(await donovanHeld()).toMatchObject({ clubId: SM_REAL.celtic });
});

test("S20.52: a match first read once it is over, as a season's load reads one, brings nobody back", async () => {
  await forgetDonovan();
  await smTickAt(SM_KICKOFF + 2 * 60 * MINUTE_MS, { [liveFixturesUrl([SM_MATCH])]: sportmonksRealLiveRead().data });
  expect(await donovanHeld()).toBeNull();
});

test("a man sent with no name whom the site doesn't hold is logged and left out, and the rest kept", async () => {
  const errors = silenceConsoleError();
  await forgetDonovan();
  await sheetsTick(SHEETS_OPEN, beforeKickoff({ change: (raw) => void (raw.lineups!.find((man) => man.player_id === DONOVAN)!.player_name = null) }));
  expect(errors).toHaveBeenCalledWith(`match ${SM_MATCH}'s line-ups: player ${DONOVAN} was sent with no name, and isn't held`);
  expect((await sheetsHeld())!.men).toHaveLength(39);
});

test("a match Sportmonks leaves out, or whose line-ups can't be read, fails alone on the sheets' row, and the held men stand", async () => {
  silenceConsoleError();
  await sheetsTick(SHEETS_OPEN, beforeKickoff());
  const men = await sheetsHeld();
  const OTHER = SM_MATCH + 1;
  await hold(t, OTHER, SM_KICKOFF, PREMIER_LEAGUE);
  const broken = beforeKickoff({ change: (raw) => void (raw.lineups!.find((man) => man.player_id === DONOVAN)!.formation_field = "right") });

  await smTickAt(SHEETS_OPEN + MINUTE_MS, { [teamSheetsUrl([SM_MATCH, OTHER])]: [broken] });
  expect((await outcomesOf(t, "teamSheets")).at(-1)).toEqual({
    ok: true,
    matches: [
      { fixtureId: SM_MATCH, ok: false, error: `Sportmonks sent formation field "right" in match ${SM_MATCH}` },
      { fixtureId: OTHER, ok: false, error: `Sportmonks sent no match ${OTHER}` },
    ],
  });
  expect(await sheetsHeld()).toEqual(men);
});

test("a sheets read Sportmonks refuses is on the sheets' own row, and another match's live points are still written", async () => {
  silenceConsoleError();
  await hold(t, SM.oldFirm, SHEETS_OPEN - LINEUPS_OUT_BEFORE_KICKOFF_MS, SCOTTISH);
  await t.run(async (ctx) => {
    const oldFirm = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", SM.oldFirm)).unique())!;
    await ctx.db.patch("fixtures", oldFirm._id, { awayClubId: SM.rangers });
  });

  await smTickAt(SHEETS_OPEN, { [liveFixturesUrl([SM.oldFirm])]: sportmonksLiveRead().data });
  expect(await outcomesOf(t, "teamSheets")).toEqual([{ ok: false, error: `${teamSheetsUrl([SM_MATCH])} answered 403: ${REFUSED}` }]);
  expect((await ticks(t)).map(({ outcome }) => outcome)).toEqual([{ ok: true, matches: [{ fixtureId: SM.oldFirm, ok: true }] }]);
  expect(await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).not.toEqual([]);
});

const dueTicks = async () => (await pendingJobs(t, tick)).map((job) => job.scheduledTime);
const arm = () => t.mutation(internal.stats.liveTicks.arrange, { feed: "sportmonksLive", ranTick: false, busy: null });

test("in the hour before a Premier League kickoff the tick goes on each minute", async () => {
  vi.stubEnv(TIMED_JOBS_SETTING, "true");
  await sheetsTick(SHEETS_OPEN, beforeKickoff({ confirmed: false }));
  expect(await dueTicks()).toEqual([SHEETS_OPEN + MINUTE_MS]);
});

test("another competition's match wakes the tick at its kickoff, unless a later Premier League match's sheets come first", async () => {
  vi.stubEnv(TIMED_JOBS_SETTING, "true");
  vi.setSystemTime(SM_KICKOFF - 2 * 24 * 60 * MINUTE_MS);
  // Kicking off half an hour before the Premier League's, whose sheets open before it.
  await hold(t, SM.oldFirm, SM_KICKOFF - 30 * MINUTE_MS, SCOTTISH);
  await arm();
  expect(await dueTicks()).toEqual([SHEETS_OPEN]);
  // And two hours before it, so ahead of its sheets.
  await hold(t, SM.rangersHearts, SM_KICKOFF - 120 * MINUTE_MS, SCOTTISH);
  await arm();
  expect(await dueTicks()).toEqual([SM_KICKOFF - 120 * MINUTE_MS]);
});
