// The admin's dubious goals (#2812; spec/24 S24.15 to S24.24, spec/07 S07.2): the rules' pick counts at
// once, the admin settles a goal once for every league, and a match with one waiting locks when it is
// settled or 3 hours after full time. The match is sportmonksLeague.harness.ts's: the recorded Old Firm
// as Hull v Everton, two of whose goals, both Hull's scorer's, the rules can't be sure of.

import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id, TableNames } from "../../../convex/_generated/dataModel";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { dubiousGoalRefusals } from "../../../convex/stats/dubiousGoalWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { GAMEWEEK, HULL_SCORER, LEAGUE_KICKOFF, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { PREMIER_LEAGUE_TITLE } from "../../../src/competition/words";
import { actingAs, ADMIN, ANN, COMMISSIONER, OUTSIDER } from "../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, PREMIER_LEAGUE, SCOTTISH, TOKEN } from "../../support/convex/sportmonks.harness";
import { LEAGUE_LIVE_READ, lateRunReads, liveRead, matchIs, readLeague, statusOfMatch, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { BELLOUMI, DEWSBURY_HALL, TZOLAKIS } from "../../support/convex/teamPoints.harness";
import { clockRunsTo, elapse, expectRefused, silenceConsoleError, siteDown, type TestConvex } from "../../support/convex/test.harness";
import { SM } from "../../support/recorded/sportmonks.payloads";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const { waiting, waitingCount, settle, ruledGoalsOf } = api.stats.dubiousGoals;
const { lock } = internal.stats.matchStats;

/** What the site's first scoring set gives for an assist. */
const ASSIST_POINTS = 3;
/** Hull's first goal, scored from Belloumi's saved shot, and the second, a header the rules find nobody for. */
const REBOUND = 502;
const HEADER = 506;

let league: ScoresLeague;
let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  league = await readLeague();
  ({ t } = league);
  // A lock makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
});

const atFullTime = (change?: (raw: RawFixture) => void) => tickReads(t, FULL_TIME, fullTimeRead(change));
/** The admin settles a goal, and what that asks for at once. */
async function settles(eventId: number, assisterId: number | null) {
  await (await actingAs(t, ADMIN)).mutation(settle, { fixtureCode: HULL_EVERTON, eventId, assisterId });
  await elapse(t, 0);
}
const goalsWaiting = async () => (await (await actingAs(t, ADMIN)).query(waiting, {})).goals;
const waitingIds = async () => (await goalsWaiting()).map(({ eventId }) => eventId);
const assistsOf = async (playerCode: number) =>
  (await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).find((row) => row.playerCode === playerCode)?.stats.assists ?? 0;
const pointsIn = async (of: ScoresLeague) => (await readTable(of))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams[0].points!;
const lineOf = async (eventId: number) =>
  (await t.run((ctx) => ctx.db.query("commentaryChunks").collect())).flatMap(({ lines }) => lines).find(({ sourceId }) => sourceId === eventId);
const lockedAt = () => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").unique())?.lockedAt);
const rowsOf = <Table extends TableNames>(table: Table) => t.run((ctx) => ctx.db.query(table).collect());
const eventOf = (raw: RawFixture, id: number) => raw.events!.find((event) => event.id === id)!;

/** A second league, the first one's teams, squads, lineups and matchups over again. */
async function secondLeague(): Promise<ScoresLeague> {
  const ids = await t.run(async (ctx) => {
    const { _id: from, _creationTime, ...fields } = (await ctx.db.get("leagues", league.leagueId))!;
    const leagueId = await ctx.db.insert("leagues", fields);
    const ids = new Map<string, string>([[from, leagueId]]);
    for (const table of ["teams", "leagueRules", "squadPlayers", "lineups", "passedDeadlines", "playedFixtures"] as const) {
      for (const row of (await ctx.db.query(table).collect()).filter((each) => each.leagueId === from)) {
        const { _id, _creationTime, ...rest } = JSON.parse(JSON.stringify(row), (_, value: unknown) => ids.get(value as string) ?? value);
        ids.set(row._id, await ctx.db.insert(table, rest));
      }
    }
    return Object.fromEntries(ids);
  });
  return { t, leagueId: ids[league.leagueId] as Id<"leagues">, annsTeam: ids[league.annsTeam] as Id<"teams">, bobsTeam: ids[league.bobsTeam] as Id<"teams"> };
}

test("S24.15, S24.16: the rules' pick counts at once, and the admin's answer moves the points in every league", async () => {
  const other = await secondLeague();
  await atFullTime();
  expect(await assistsOf(BELLOUMI)).toBe(1);
  const before = await Promise.all([pointsIn(league), pointsIn(other)]);

  await settles(REBOUND, null);
  expect(await assistsOf(BELLOUMI)).toBe(0);
  expect(await Promise.all([pointsIn(league), pointsIn(other)])).toEqual(before.map((points) => points - ASSIST_POINTS));

  // He changes his mind before the lock: to the goalkeeper, then back to the rules' man.
  await settles(REBOUND, TZOLAKIS);
  expect(await assistsOf(TZOLAKIS)).toBe(1);
  await settles(REBOUND, BELLOUMI);
  expect(await assistsOf(TZOLAKIS)).toBe(0);
  expect(await Promise.all([pointsIn(league), pointsIn(other)])).toEqual(before);
});

test("S24.16: his answer stands through every later read, with commentary or without", async () => {
  await atFullTime();
  await settles(REBOUND, TZOLAKIS);
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, fullTimeRead((raw) => void delete raw.comments));
  expect([await assistsOf(BELLOUMI), await assistsOf(TZOLAKIS)]).toEqual([0, 1]);
  expect(await waitingIds()).toEqual([HEADER]);
});

test("S24.18: the goal's line says under review, then the man and why, or that the admin set it", async () => {
  await atFullTime();
  expect(await lineOf(REBOUND)).toMatchObject({ text: "12' GOAL Kyogo Furuhashi, assist under review", ruled: { underReview: true, reason: null } });
  await settles(REBOUND, BELLOUMI);
  expect(await lineOf(REBOUND)).toMatchObject({ text: "12' GOAL Kyogo Furuhashi, assist Luke McCowan (his shot, scored on the rebound)", ruled: { underReview: false } });
  await settles(HEADER, TZOLAKIS);
  expect(await lineOf(HEADER)).toMatchObject({
    text: "45+1' GOAL Kyogo Furuhashi, assist Kasper Schmeichel (after review)",
    playerCodes: [HULL_SCORER, TZOLAKIS],
    ruled: { underReview: false, reason: "after review" },
  });
});

test("S24.18: the match page's scorers say how each goal's assist stands, naming nobody while it is under review", async () => {
  await atFullTime();
  const scorers = async () => (await (await actingAs(t, ANN)).query(api.match.matchPage.ofMatch, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON }))!.scorers.home;
  expect((await scorers()).map(({ assist }) => assist)).toEqual(Array(2).fill({ underReview: true, assister: null, reason: null }));
  await settles(REBOUND, null);
  expect((await scorers())[0]!.assist).toEqual({ underReview: false, assister: null, reason: "after review" });
  await settles(REBOUND, BELLOUMI);
  expect((await scorers())[0]!.assist).toEqual({ underReview: false, assister: expect.any(String), reason: "his shot, scored on the rebound" });
});

test("S24.18: his card says how the assist of each of his goals the site ruled stands, and nothing of another man's", async () => {
  await atFullTime();
  const goalsOf = async (playerCode: number, email = ANN) =>
    (await actingAs(t, email)).query(ruledGoalsOf, { leagueId: league.leagueId, playerCode, fixtureCode: HULL_EVERTON });
  const underReview = { underReview: true, assister: null, reason: null };
  expect(await goalsOf(HULL_SCORER)).toEqual([
    { minute: "12'", assist: underReview },
    { minute: "45+1'", assist: underReview },
  ]);
  await settles(REBOUND, BELLOUMI);
  await settles(HEADER, null);
  expect(await goalsOf(HULL_SCORER)).toEqual([
    { minute: "12'", assist: { underReview: false, assister: expect.any(String), reason: "his shot, scored on the rebound" } },
    { minute: "45+1'", assist: { underReview: false, assister: null, reason: expect.any(String) } },
  ]);
  expect(await goalsOf(BELLOUMI)).toEqual([]);
  await expectRefused(goalsOf(HULL_SCORER, OUTSIDER), refusals.notInLeague);
});

test("S24.22: with a goal waiting the match isn't locked 2 hours 59 minutes after full time, and is at 3 hours, the rules' pick standing", async () => {
  await atFullTime();
  await clockRunsTo(t, FULL_TIME + 3 * HOUR_MS - MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("complete");
  expect(await rowsOf("finalScores")).toEqual([]);

  await clockRunsTo(t, FULL_TIME + 3 * HOUR_MS + MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await assistsOf(BELLOUMI)).toBe(1);
  expect(await waitingIds()).toEqual([]);
  expect((await lineOf(REBOUND))!.text).toBe("12' GOAL Kyogo Furuhashi, assist Luke McCowan (his shot, scored on the rebound)");
  // S24.23: the panel is closed.
  await expectRefused(settles(REBOUND, null), dubiousGoalRefusals.closed);
});

test("S24.22, S15.13: the 3 hours are the admin's setting", async () => {
  await (await actingAs(t, ADMIN)).mutation(api.admin.platformSettings.save, { ...FIRST_PLATFORM_SETTINGS, dubiousGoalsLockHours: 5 });
  await atFullTime();
  await clockRunsTo(t, FULL_TIME + 5 * HOUR_MS - MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("complete");
  await clockRunsTo(t, FULL_TIME + 5 * HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
});

test("S24.22: settling the last goal waiting after the first hour locks the match there and then", async () => {
  await atFullTime();
  await clockRunsTo(t, FULL_TIME + 2 * HOUR_MS);
  await settles(REBOUND, BELLOUMI);
  expect(await statusOfMatch(t)).toBe("complete");
  await settles(HEADER, null);
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await lockedAt()).toBe(FULL_TIME + 2 * HOUR_MS);
});

test("S07.2, S07.17: settling the last goal to a man whose assists the admin set lists no late correction at the next read (#4307)", async () => {
  await atFullTime();
  await (await actingAs(t, ADMIN)).mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: HULL_EVERTON, playerCode: TZOLAKIS, figures: [{ stat: "assists", value: 0 }] });
  await clockRunsTo(t, FULL_TIME + 2 * HOUR_MS);
  await settles(REBOUND, BELLOUMI);
  await settles(HEADER, TZOLAKIS);
  expect(await statusOfMatch(t)).toBe("locked");
  await lateRunReads(t, FULL_TIME + 3 * HOUR_MS, fullTimeRead());
  expect(await rowsOf("lateStatCorrections")).toEqual([]);
  // A real change by Sportmonks after the lock is still listed: it names another man as the header's assister.
  await lateRunReads(t, FULL_TIME + 4 * HOUR_MS, fullTimeRead((raw) => void (eventOf(raw, HEADER).related_player_id = BELLOUMI)));
  expect((await rowsOf("lateStatCorrections")).find(({ playerCode }) => playerCode === TZOLAKIS)?.changes).toEqual([{ stat: "assists", locked: 1, sent: 0 }]);
});

test("S07.2: a match whose goals are settled inside the hour still waits the hour for corrections", async () => {
  await atFullTime();
  await settles(REBOUND, BELLOUMI);
  await settles(HEADER, null);
  await clockRunsTo(t, FULL_TIME + HOUR_MS - MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("complete");
  await clockRunsTo(t, FULL_TIME + HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
});

test("S24.22: with the lock's job late, a goal can't be settled past the 3 hours, and the job locks the match when it comes", async () => {
  await atFullTime();
  siteDown(4 * HOUR_MS);
  expect(await statusOfMatch(t)).toBe("complete");
  await expectRefused(settles(REBOUND, null), dubiousGoalRefusals.closed);
  await clockRunsTo(t, Date.now() + HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await assistsOf(BELLOUMI)).toBe(1);
});

test("S24.22: a match whose lock job was lost is locked by its next read past the 3 hours", async () => {
  await atFullTime();
  await t.run(async (ctx) => {
    for (const job of await ctx.db.system.query("_scheduled_functions").collect()) if (job.state.kind === "pending") await ctx.scheduler.cancel(job._id);
  });
  await lateRunReads(t, FULL_TIME + 3 * HOUR_MS, fullTimeRead());
  await clockRunsTo(t, Date.now());
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await waitingIds()).toEqual([]);
});

test("S05.54, S16.5: each league's gameweek goes final once, after the lock, and each manager has one result letter from it, however often the lock runs", async () => {
  const other = await secondLeague();
  const annsResults = async () => (await rowsOf("letters")).filter(({ kind, to }) => kind === "result" && to === ANN).length;
  await atFullTime();
  await clockRunsTo(t, FULL_TIME + 2 * HOUR_MS);
  expect(await rowsOf("finalScores")).toEqual([]);
  expect(await annsResults()).toBe(0);
  await settles(REBOUND, null);
  await settles(HEADER, null);
  await clockRunsTo(t, Date.now());
  const stored = await rowsOf("finalScores");
  expect(new Set(stored.map(({ leagueId }) => leagueId))).toEqual(new Set([league.leagueId, other.leagueId]));
  expect(await annsResults()).toBe(2);
  const finalAt = async () => (await rowsOf("gameweekStarts")).filter((row) => row.finalAt !== undefined).map((row) => [row.gameweek, row.finalAt]);
  expect(await finalAt()).toEqual([[GAMEWEEK, FULL_TIME + 2 * HOUR_MS]]);

  await t.mutation(lock, { fixtureCode: HULL_EVERTON });
  await clockRunsTo(t, FULL_TIME + 4 * HOUR_MS);
  expect(await rowsOf("finalScores")).toEqual(stored);
  expect(await annsResults()).toBe(2);
  expect(await finalAt()).toEqual([[GAMEWEEK, FULL_TIME + 2 * HOUR_MS]]);
  expect(await lockedAt()).toBe(FULL_TIME + 2 * HOUR_MS);
});

test("S24.2, S24.22: once Sportmonks names both goals' men, neither holds the match, and it locks at that read", async () => {
  await atFullTime();
  await clockRunsTo(t, FULL_TIME + 90 * MINUTE_MS);
  await lateRunReads(t, FULL_TIME + 90 * MINUTE_MS, fullTimeRead((raw) => {
    for (const id of [REBOUND, HEADER]) eventOf(raw, id).related_player_id = SM.schmeichel;
  }));
  await clockRunsTo(t, Date.now());
  expect(await waitingIds()).toEqual([]);
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await assistsOf(BELLOUMI)).toBe(0);
});

test("S24.22: a goal struck off by the feed no longer waits, nor holds the match", async () => {
  await atFullTime();
  await settles(REBOUND, BELLOUMI);
  await clockRunsTo(t, FULL_TIME + 90 * MINUTE_MS);
  await lateRunReads(t, Date.now(), fullTimeRead((raw) => {
    raw.events = raw.events!.filter(({ id }) => id !== HEADER);
    eventOf(raw, 504).result = "1-1";
    raw.scores!.find(({ description, score }) => description === "CURRENT" && score.participant === "home")!.score.goals = 1;
  }));
  await clockRunsTo(t, Date.now());
  expect(await waitingIds()).toEqual([]);
  expect(await statusOfMatch(t)).toBe("locked");
});

test("S24.16: a goal the feed gives to another scorer is another goal, so it waits again with the rules' pick", async () => {
  await atFullTime();
  await settles(HEADER, TZOLAKIS);
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead((raw) => void (eventOf(raw, HEADER).player_id = SM.mcCowan)));
  expect(await waitingIds()).toContain(HEADER);
  expect(await assistsOf(TZOLAKIS)).toBe(0);
});

test("S24.2: Sportmonks' own assist, coming after the admin's answer, is the one that counts, and can't be changed", async () => {
  await atFullTime();
  await settles(REBOUND, null);
  await settles(HEADER, null);
  // Two blank goals and one assist in Belloumi's stats can't say which: the first goal named, the second is his.
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead((raw) => {
    eventOf(raw, HEADER).related_player_id = SM.schmeichel;
    raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details!.push({ type_id: SPORTMONKS_STAT_IDS.assists, data: { value: 1 } });
  }));
  expect(await assistsOf(BELLOUMI)).toBe(1);
  await expectRefused(settles(REBOUND, null), dubiousGoalRefusals.notDubious);
  await expectRefused(settles(HEADER, null), dubiousGoalRefusals.notDubious);
});

test("S24.17: settling leaves a commissioner's override of the man's points as he set it, before the lock and after", async () => {
  await atFullTime();
  const override = async (points: number) => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.table.pointsOverrides.override, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON, playerCode: BELLOUMI, points, reason: "Agreed" });
    await elapse(t, 0);
  };
  await override(20);
  const [points, rows] = [await pointsIn(league), await rowsOf("pointsOverrides")];
  await settles(REBOUND, null);
  expect(await assistsOf(BELLOUMI)).toBe(0);
  expect(await pointsIn(league)).toBe(points);
  expect(await rowsOf("pointsOverrides")).toEqual(rows);

  await clockRunsTo(t, FULL_TIME + 3 * HOUR_MS);
  await override(21);
  expect(await pointsIn(league)).toBe(points + 1);
});

/** The men's records as a read already under way would write them. */
const recordsAsRead = async () =>
  (await rowsOf("playerMatchStats")).map(({ playerCode, fixtureCode, started, played, arrived, stats, clubCode }) => ({ playerCode, fixtureCode, started, played, arrived, stats, clubCode }));

test("S24.16: after full time his answer moves the man's season assists too, and a read already under way can't put them back", async () => {
  const seasonAssists = async () => (await rowsOf("playerSeasonStats")).find(({ playerCode }) => playerCode === BELLOUMI)?.stats.assists ?? 0;
  await atFullTime();
  expect(await seasonAssists()).toBe(1);
  const older = await recordsAsRead();
  vi.setSystemTime(FULL_TIME + 2_000);
  await settles(REBOUND, null);
  expect(await seasonAssists()).toBe(0);
  await t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: HULL_EVERTON, competition: PREMIER_LEAGUE, readAt: FULL_TIME, records: older });
  expect([await assistsOf(BELLOUMI), await seasonAssists()]).toEqual([0, 0]);
});

test("S24.16: a goal is settled while the match is still on, and a read already under way can't undo it", async () => {
  await tickReads(t, LEAGUE_LIVE_READ, liveRead());
  expect((await goalsWaiting()).map(({ closesAt }) => closesAt)).toEqual([null, null]);
  const older = await recordsAsRead();
  vi.setSystemTime(LEAGUE_LIVE_READ + 2_000);
  await settles(REBOUND, null);
  expect(await assistsOf(BELLOUMI)).toBe(0);
  await t.mutation(internal.stats.liveStats.upsertLive, { fixtureCode: HULL_EVERTON, competition: PREMIER_LEAGUE, readAt: LEAGUE_LIVE_READ, minute: 67, records: older });
  expect(await assistsOf(BELLOUMI)).toBe(0);
  await tickReads(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead());
  expect(await assistsOf(BELLOUMI)).toBe(0);
});

test("S24.19, S24.21, S24.29: the list gives each goal waiting, with its men, their numbers and the commentary around it", async () => {
  await atFullTime();
  expect(await (await actingAs(t, ADMIN)).query(waitingCount, {})).toBe(2);
  const [first] = await goalsWaiting();
  const scorer = { playerId: HULL_SCORER, name: "Kyogo Furuhashi", number: 8 };
  const belloumi = { playerId: BELLOUMI, name: "Luke McCowan", number: 14 };
  expect(first).toMatchObject({
    fixtureCode: HULL_EVERTON,
    eventId: REBOUND,
    competition: PREMIER_LEAGUE_TITLE,
    competitionId: PREMIER_LEAGUE,
    home: { shortName: "HUL", goals: 2 },
    away: { shortName: "EVE", goals: 1 },
    minute: 12,
    ownGoal: false,
    club: "Hull City",
    scorer,
    pick: { assister: belloumi, reason: "his shot, scored on the rebound" },
    men: [{ playerId: TZOLAKIS, name: "Kasper Schmeichel", number: 1, onPitch: true }, { ...belloumi, onPitch: false }],
    fullTimeAt: FULL_TIME,
    closesAt: FULL_TIME + 3 * HOUR_MS,
  });
  expect(first!.said.map(({ minute, isGoal }) => [minute, isGoal])).toEqual([[11, false], [12, true]]);
});

test("S24.16: it is refused for a man on the other side, the scorer, one who hadn't come on, and a goal that isn't dubious", async () => {
  await atFullTime();
  await expectRefused(settles(REBOUND, DEWSBURY_HALL), dubiousGoalRefusals.notHis);
  await expectRefused(settles(REBOUND, HULL_SCORER), dubiousGoalRefusals.notHis);
  await expectRefused(settles(HEADER, BELLOUMI), dubiousGoalRefusals.notHis);
  await expectRefused(settles(504, null), dubiousGoalRefusals.notDubious);
  expect(await assistsOf(BELLOUMI)).toBe(1);
});

test("S24.22, S07.16: a match still short of a man's stats closes its goals and locks at 3 hours, his stats worked out", async () => {
  const noStats = (raw: RawFixture) => void (raw.lineups!.find((man) => man.player_id === SM.tavernier)!.details = []);
  await atFullTime(noStats);
  await lateRunReads(t, FULL_TIME + 3 * HOUR_MS, fullTimeRead(noStats));
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await waitingIds()).toEqual([]);
  await expectRefused(settles(REBOUND, null), dubiousGoalRefusals.closed);
  await lateRunReads(t, FULL_TIME + 4 * HOUR_MS, fullTimeRead());
  expect(await statusOfMatch(t)).toBe("locked");
  expect(await assistsOf(BELLOUMI)).toBe(1);
});

test("S20.39: another competition's goal waits and is settled as the Premier League's are, its league named", async () => {
  await matchIs(t, { competition: SCOTTISH });
  await atFullTime();
  expect((await goalsWaiting()).map(({ competition }) => competition)).toEqual(["Scottish Premiership", "Scottish Premiership"]);
  await settles(REBOUND, null);
  expect(await assistsOf(BELLOUMI)).toBe(0);
});

test("S05.7: a match marked abandoned holds no goal for the admin", async () => {
  await tickReads(t, LEAGUE_LIVE_READ, liveRead());
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  expect(await waitingIds()).toEqual([]);
  await expectRefused(settles(REBOUND, null), dubiousGoalRefusals.closed);
});
