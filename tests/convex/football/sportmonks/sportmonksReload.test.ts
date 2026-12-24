// This season's played matches loaded from Sportmonks by hand (#3446; spec/20 S20.39): ten a call,
// each locked at once and dated from its kickoff, carried on from what is held, and nothing sent or
// worked out until the last is in. The league is sportmonksLeague.harness.ts's, Ann (Hull) against
// Bob (Everton), with more of Hull v Everton played before its own match.

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { FIRST_PLATFORM_SETTINGS } from "../../../../convex/admin/platformSettingDefaults";
import type { TableNames } from "../../../../convex/_generated/dataModel";
import { MATCHES_A_CALL } from "../../../../convex/football/sportmonks/sportmonksReload";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonksUrls";
import type { RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { LINEUP_BENCH, SM_STATE } from "../../../../convex/football/sportmonks/sportmonksIds";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/sportmonks/sportmonksStats";
import { LIVE_WINDOW_MS } from "../../../../convex/shared/dueMatches";
import { DAY_MS, HOUR_MS } from "../../../../convex/shared/time";
import { sumStats } from "../../../../convex/stats/statTotals";
import { GAMEWEEK, HULL_SCORER, LEAGUE_KICKOFF, losePlayer } from "../../../support/convex/gameweekScores.harness";
import { EVERTON, HULL, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, PREMIER_LEAGUE, SCOTTISH, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, matchIs, readLeague } from "../../../support/convex/sportmonksLeague.harness";
import { everyJobRuns, everyRow, MADE_UP_CODES, silenceConsoleError, silenceConsoleWarn, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

const { season } = internal.football.sportmonks.sportmonksReload;
/** A week after the league's match, the last played. */
const LOADED_AT = LEAGUE_KICKOFF + 7 * DAY_MS;
/** How long after kickoff an old match is taken to have locked: over by the window's end, then an hour. */
const LOCKED_AFTER = LIVE_WINDOW_MS + HOUR_MS;
/** How long after kickoff a load takes a match: one with a dubious goal may wait 3 hours for the admin (`S24.22`). */
const LOADED_AFTER = LIVE_WINDOW_MS + 3 * HOUR_MS;
const EARLIER_MATCHES = 22;
const PLAYED_MATCHES = EARLIER_MATCHES + 1;
/** Earlier matches a day apart, five to a gameweek, back from the league's own. */
const EARLIER = Array.from({ length: EARLIER_MATCHES }, (_, index) => ({
  code: MADE_UP_CODES + index,
  gameweek: GAMEWEEK - 1 - Math.floor(index / 5),
  kickoff: LEAGUE_KICKOFF - (index + 1) * DAY_MS,
}));
const FIRST_CALL = EARLIER.slice(0, MATCHES_A_CALL).map(({ code }) => code);

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  logged = vi.spyOn(console, "log").mockImplementation(() => {});
});

/** The league with every match played and none read, at `LOADED_AT`. */
async function emptied(): Promise<TestConvex> {
  const { t } = await readLeague();
  await t.run(async (ctx) => {
    for (const match of EARLIER) await ctx.db.insert("fixtures", { ...match, competition: PREMIER_LEAGUE, homeClubCode: HULL, awayClubCode: EVERTON });
  });
  vi.setSystemTime(LOADED_AT);
  return t;
}

/** Sportmonks answering each match asked for as the recorded one at full time, its scorer's shots
 *  its own, changed by `change`; the calls past `answered` refused. Returns the ids each call asked for. */
function sending({ change = () => {}, answered = Number.POSITIVE_INFINITY }: { change?: (raw: RawFixture, id: number) => void; answered?: number } = {}): number[][] {
  const asked: number[][] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const ids = url.match(/multi\/([\d,]+)\?/)![1].split(",").map(Number);
    asked.push(ids);
    if (asked.length > answered) return Response.json({ message: "Too many requests" }, { status: 429 });
    return Response.json({
      data: ids.map((id) => {
        const read = fullTimeRead((raw) => {
          raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.minutes)!.data!.value = 60 + (id % 30);
          change(raw, id);
        });
        return { ...asHullEverton(read).data[0], id };
      }),
    });
  }));
  return asked;
}

async function load(t: TestConvex, args: { competition?: number; atMost?: number } = {}) {
  await t.action(season, { competition: PREMIER_LEAGUE, ...args });
  await everyJobRuns(t);
}

const statuses = (t: TestConvex) => t.run((ctx) => ctx.db.query("matchStatsStatus").collect());
const statusOf = async (t: TestConvex, code: number) => (await statuses(t)).find(({ fixtureCode }) => fixtureCode === code);
const recordsHeld = (t: TestConvex) => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
const finals = async (t: TestConvex) => new Map((await t.run((ctx) => ctx.db.query("gameweekStarts").collect())).map(({ gameweek, finalAt }) => [gameweek, finalAt]));
/** The names of the jobs asked for at the load, not in making the league. */
const jobsAsked = async (t: TestConvex) =>
  new Set((await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).filter(({ scheduledTime }) => scheduledTime >= LOADED_AT).map(({ name }) => name));
/** The letters sent since the league was made, whose own are of managers joining. */
const lettersSent = async (t: TestConvex) => (await t.run((ctx) => ctx.db.query("letters").collect())).filter(({ at }) => at >= LOADED_AT);

/** Tables making the league fills at random, which no load writes. */
const RANDOM: ReadonlySet<string> = new Set(["teams", "authVerificationCodes"]);
/** What the site holds, less `RANDOM`, Convex's own ids and the order it was written in. */
async function heldBy(t: TestConvex): Promise<Record<string, string[]>> {
  const rows = Object.entries(await everyRow(t)) as [TableNames, Record<string, unknown>[]][];
  return Object.fromEntries(rows.filter(([table]) => !RANDOM.has(table)).map(([table, held]) => [table, held.map(({ _id, _creationTime, ...row }) => JSON.stringify(row)).sort()]));
}

test("S20.39: every played match is loaded ten a call and locked, its full time and lock from its kickoff and never the load", SLOW_TEST, async () => {
  const t = await emptied();
  const asked = sending();
  await load(t);

  expect(asked.map(({ length }) => length)).toEqual([MATCHES_A_CALL, MATCHES_A_CALL, PLAYED_MATCHES - 2 * MATCHES_A_CALL]);
  expect(new Set(asked.flat()).size).toBe(PLAYED_MATCHES);
  const held = await statuses(t);
  expect(held).toHaveLength(PLAYED_MATCHES);
  for (const { code, kickoff } of EARLIER) {
    expect(held.find(({ fixtureCode }) => fixtureCode === code)).toMatchObject({ state: "locked", fullTimeAt: kickoff + LIVE_WINDOW_MS, lockedAt: kickoff + LOCKED_AFTER });
  }
  expect(new Set((await recordsHeld(t)).map(({ state }) => state))).toEqual(new Set(["locked"]));
  expect(logged).toHaveBeenLastCalledWith(`Season load, competition ${PREMIER_LEAGUE}: done, every match locked`);
});

test("S20.42: each man's season totals are his matches added up, and his points and stars are worked out with them", SLOW_TEST, async () => {
  const t = await emptied();
  sending();
  await load(t);

  const records = await recordsHeld(t);
  const totals = await t.run((ctx) => ctx.db.query("playerSeasonStats").collect());
  const men = new Set(records.map(({ playerCode }) => playerCode));
  expect(men.size).toBe(4);
  expect(new Set(totals.map(({ playerCode }) => playerCode))).toEqual(men);
  for (const { playerCode, stats } of totals) expect(stats).toEqual(sumStats(records.filter((record) => record.playerCode === playerCode).map((record) => record.stats)));
  expect(totals.find(({ playerCode }) => playerCode === HULL_SCORER)!.stats.goals_scored).toBe(2 * PLAYED_MATCHES);
  expect(new Set(await t.run(async (ctx) => (await ctx.db.query("playerSeasonPoints").collect()).map(({ playerCode }) => playerCode)))).toEqual(men);
  const rated = await t.run(async (ctx) => (await ctx.db.query("playerRoleStars").collect()).filter(({ matches }) => matches > 0));
  expect(new Set(rated.map(({ playerCode }) => playerCode))).toEqual(men);
});

test("a man who has left the league since has his matches added up too, so he isn't short of them if he comes back", SLOW_TEST, async () => {
  const t = await emptied();
  await losePlayer({ t }, HULL_SCORER);
  sending();
  await load(t);
  await load(t);
  const his = (await t.run((ctx) => ctx.db.query("playerSeasonStats").collect())).filter(({ playerCode }) => playerCode === HULL_SCORER);
  expect(his.map(({ stats }) => stats.goals_scored)).toEqual([2 * PLAYED_MATCHES]);
});

test("S20.39: a man in no squad now is held as dropped from his matches, his totals and points worked out; one sent with no id is left out and named", SLOW_TEST, async () => {
  const t = await emptied();
  const warned = silenceConsoleWarn();
  const gone = MADE_UP_CODES + EARLIER_MATCHES;
  const [unknownIn] = FIRST_CALL;
  sending({
    change: (raw, id) => {
      const scorer = raw.lineups!.find((man) => man.player_id === SM.kyogo)!;
      raw.lineups!.push({ ...scorer, player_id: gone, player_name: "Gone Man" });
      if (id === unknownIn) raw.lineups!.push({ ...scorer, player_id: null, player_name: "No Id", type_id: LINEUP_BENCH, details: [] });
    },
  });
  await load(t);

  const held = await t.run(async (ctx) => ({
    man: (await ctx.db.query("players").collect()).filter(({ code }) => code === gone),
    totals: (await ctx.db.query("playerSeasonStats").collect()).filter(({ playerCode }) => playerCode === gone),
    points: (await ctx.db.query("playerSeasonPoints").collect()).filter(({ playerCode }) => playerCode === gone),
  }));
  expect(held.man).toMatchObject([{ name: "Gone Man", clubCode: HULL, droppedAt: LOADED_AT }]);
  expect(held.totals).toHaveLength(1);
  expect(held.points).toHaveLength(1);
  expect(await statusOf(t, unknownIn)).toMatchObject({ state: "locked" });
  expect(warned.mock.calls.flat()).toContain(`match ${unknownIn}: Sportmonks sent no player id for No Id (bench, 0 stats), so he is left out`);
});

test("no email or letter is sent and no league is asked to score: all that follows is the season worked out once", SLOW_TEST, async () => {
  const t = await emptied();
  sending();
  await load(t);

  expect(await jobsAsked(t)).toEqual(
    new Set(["football/sportmonks/sportmonksReload:season", "stats/seasonStats:rebuild", "stats/seasonPoints:rebuild", "stars/starsRefresh:refreshAll", "stars/starsRefresh:refreshGone", "stars/starsRefresh:rank"]),
  );
  expect(await lettersSent(t)).toEqual([]);
  expect(await t.run((ctx) => ctx.db.query("finalScores").collect())).toEqual([]);
});

test("S14.39: each gameweek went final at its last match's lock, and one that already holds the moment keeps it", SLOW_TEST, async () => {
  const t = await emptied();
  const kept = LEAGUE_KICKOFF - 2 * HOUR_MS;
  const newestOf = (gameweek: number) => EARLIER.find((match) => match.gameweek === gameweek)!.kickoff;
  await t.run((ctx) => ctx.db.insert("gameweekStarts", { competition: PREMIER_LEAGUE, season: 2026, gameweek: GAMEWEEK - 1, firstKickoff: newestOf(GAMEWEEK - 1), recordedAt: kept, finalAt: kept }));
  sending();
  await load(t);

  const held = await finals(t);
  expect(held.get(GAMEWEEK)).toBe(LEAGUE_KICKOFF + LOCKED_AFTER);
  expect(held.get(GAMEWEEK - 1)).toBe(kept);
  expect(held.get(GAMEWEEK - 2)).toBe(newestOf(GAMEWEEK - 2) + LOCKED_AFTER);
});

test("a second run asks Sportmonks for nothing and changes nothing", SLOW_TEST, async () => {
  const t = await emptied();
  sending();
  await load(t);
  const before = await heldBy(t);

  vi.setSystemTime(LOADED_AT + HOUR_MS);
  const asked = sending();
  await load(t);
  expect(asked).toEqual([]);
  expect(await heldBy(t)).toEqual(before);
});

test("a run Sportmonks refuses half way stops with its answer, and run again ends as one clean run does", SLOW_TEST, async () => {
  const clean = await emptied();
  sending();
  await load(clean);

  silenceConsoleError();
  const t = await emptied();
  const asked = sending({ answered: 1 });
  await load(t);
  expect(asked).toHaveLength(2);
  expect(await statuses(t)).toHaveLength(MATCHES_A_CALL);
  expect(await t.run((ctx) => ctx.db.query("playerSeasonStats").collect())).toEqual([]);
  await expect(t.action(season, { competition: PREMIER_LEAGUE })).rejects.toThrow("answered 429: Too many requests");

  vi.setSystemTime(LOADED_AT);
  sending();
  await load(t);
  expect(await heldBy(t)).toEqual(await heldBy(clean));
});

test("told how many, it stops there and works nothing out, and the next run carries on", SLOW_TEST, async () => {
  const t = await emptied();
  const asked = sending();
  await load(t, { atMost: MATCHES_A_CALL + 2 });
  expect(asked.map(({ length }) => length)).toEqual([MATCHES_A_CALL, 2]);
  expect(await jobsAsked(t)).toEqual(new Set(["football/sportmonks/sportmonksReload:season"]));

  await load(t);
  expect(new Set(asked.flat()).size).toBe(asked.flat().length);
  expect((await statuses(t)).filter(({ state }) => state === "locked")).toHaveLength(PLAYED_MATCHES);
});

test("S07.16: a match left out and one called abandoned are named and left, one with a man missing loads with his stats worked out, and no mark or letter made", SLOW_TEST, async () => {
  const t = await emptied();
  const failures = silenceConsoleError();
  const [notOver, abandoned, unsent] = FIRST_CALL;
  sending({
    change: (raw, id) => {
      if (id === notOver) raw.state_id = SM_STATE.postponed;
      if (id === abandoned) raw.state_id = SM_STATE.abandoned;
      if (id === unsent) raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details = [];
    },
  });
  await load(t);

  const said = (code: number) => failures.mock.calls.flat().find((line) => String(line).startsWith(`match ${code} wasn't loaded and locked`));
  expect(said(notOver)).toContain("Sportmonks has it as upcoming");
  expect(said(abandoned)).toContain("Sportmonks calls it abandoned, so it is left to late stats");
  expect(said(unsent)).toBeUndefined();
  expect(await statusOf(t, notOver)).toBeUndefined();
  expect(await statusOf(t, abandoned)).toBeUndefined();
  expect(await statusOf(t, unsent)).toMatchObject({ state: "locked", workedOut: true });
  expect((await statuses(t)).filter(({ state }) => state === "locked")).toHaveLength(PLAYED_MATCHES - 2);
  expect(await t.run((ctx) => ctx.db.query("abandonedMatches").collect())).toEqual([]);
  expect(await lettersSent(t)).toEqual([]);
  expect(logged).toHaveBeenLastCalledWith(`Season load, competition ${PREMIER_LEAGUE}: done, these not locked: ${[notOver, abandoned].join(", ")}`);
  // It locked when its goals closed; the man's stats coming on the next load fill his record, the lock as it was.
  sending();
  await load(t);
  expect(await statusOf(t, unsent)).toMatchObject({ state: "locked", lockedAt: EARLIER[2].kickoff + LIVE_WINDOW_MS + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS });
});

test("S07.2: a match still inside its correction window is left to late stats", SLOW_TEST, async () => {
  const t = await emptied();
  const asked = sending();
  vi.setSystemTime(LEAGUE_KICKOFF + LOADED_AFTER - 1);
  await load(t);
  expect(asked.flat()).not.toContain(HULL_EVERTON);
  expect(await statuses(t)).toHaveLength(EARLIER_MATCHES);
  expect((await finals(t)).get(GAMEWEEK)).toBeUndefined();

  vi.setSystemTime(LEAGUE_KICKOFF + LOADED_AFTER);
  await load(t);
  expect(await statusOf(t, HULL_EVERTON)).toMatchObject({ state: "locked" });
});

test("S20.39: another competition's matches are loaded and nothing of the Premier League's is worked out from them", async () => {
  const { t } = await readLeague();
  await matchIs(t, { competition: SCOTTISH });
  vi.setSystemTime(LOADED_AT);
  sending();
  await load(t, { competition: SCOTTISH });
  expect(await statuses(t)).toMatchObject([{ fixtureCode: HULL_EVERTON, competition: SCOTTISH, state: "locked" }]);
  expect(await jobsAsked(t)).toEqual(new Set());
  expect(await finals(t)).toEqual(new Map());

  await expect(load(t)).rejects.toThrow(`Competition ${PREMIER_LEAGUE} holds no matches`);
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, "");
  await expect(load(t, { competition: SCOTTISH })).rejects.toThrow("has no Sportmonks token");
});
