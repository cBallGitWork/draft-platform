import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { STALE_AFTER_MS, startRefusals } from "../../../convex/e2e/startGameweek";
import { recordingRefusals } from "../../../convex/e2e/recording";
import { noDeadlineToComeRefusal } from "../../../convex/gameweeks/setDeadline";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { LIVE_WINDOW_MS } from "../../../convex/football/feed/dueMatches";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { GOALS } from "../../../convex/scoring/statKeys";
import { completeRecord } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, adminCreatesLeague, ANN, BOB, CAT, DAN, LEAGUE_NAME, lettersTo } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import {
  draftedLeague, failedJobs, HELD_GAMEWEEKS, seasonBefore, latestRun, matchesOf, pressPlay, RECORDED_SEASON, recordedStats, runsOut, squadHeld, storedScores, totalFromRecording, twoSeasons,
  type DraftedLeague,
} from "../../support/convex/testGameweeks.harness";
import { clockRunsTo, everyRow, expectRefused, pendingJobs, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// "Play a gameweek" (spec/20 S20.46, S20.47, S20.50; #3075): the next gameweek, in every league at once,
// from its deadline to its bids, each player doing what he did in last season's.

// Each plays whole gameweeks, several seconds of work.
vi.setConfig({ testTimeout: SLOW_TEST.timeout });

let t: TestConvex;
let league: DraftedLeague;
beforeEach(async () => {
  t = await twoSeasons(true);
  league = await draftedLeague(t);
});

const play = async () => {
  const pressed = await pressPlay(t);
  await runsOut(t);
  return pressed;
};
const rowsIn = <Table extends "passedDeadlines" | "deadlineStars" | "waiverOrders" | "fixtures" | "testGameweeks" | "liveScores" | "recaps" | "playerMatchStats" | "matchScores">(table: Table) => t.run((ctx) => ctx.db.query(table).collect());
const done = { how: "recording", state: "done", problem: null, leaguesLeft: [], recordedSeason: RECORDED_SEASON, matches: 3, matchesEnded: 3 };
const EMAILS = [ANN, BOB, CAT, DAN];

/** Every team's stored points are those its men earned in last season's gameweek. */
async function scoredFromRecording(of: DraftedLeague, gameweek: number) {
  const stored = await storedScores(t, of.leagueId, gameweek);
  expect(stored.size).toBe(of.teams.length);
  for (const [index, email] of EMAILS.entries()) expect(stored.get(of.teams[index]), email).toBe(await totalFromRecording(t, of, email, gameweek));
  expect(new Set(stored.values()).size).toBeGreaterThan(1);
}

describe("S20.50: one press", () => {
  test("takes every league from before its deadline to its bids", async () => {
    // A second league, its deadline five hours before the first kickoff, begins at the same moment.
    const second = await draftedLeague(t, "Early League");
    await changeEveryRules(t, second.leagueId, (rules) => ({ ...rules, deadline: { minutesBeforeFirstKickoff: 300 } }));
    const now = Date.now();

    expect(await play()).toEqual({ gameweek: 1 });

    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect((await rowsIn("passedDeadlines")).map(({ leagueId, gameweek, deadline }) => ({ leagueId, gameweek, deadline }))).toEqual(
      [league, second].map(({ leagueId }) => ({ leagueId, gameweek: 1, deadline: now })),
    );
    for (const each of [league, second]) await scoredFromRecording(each, 1);
    expect(await rowsIn("deadlineStars")).toHaveLength(8);
    expect(await rowsIn("liveScores")).toEqual([]);
    for (const { madeAt } of await rowsIn("waiverOrders")) expect(madeAt).toBeGreaterThan(now);
    expect(await failedJobs(t)).toEqual([]);
  });

  test("shows each league's live scores on the way", async () => {
    await pressPlay(t);
    const [{ _id: runId }] = await rowsIn("testGameweeks");
    const { matches } = await t.query(internal.e2e.gameweekRun.toPlay, { runId });
    await t.mutation(internal.e2e.gameweekRun.keepDeadline, { runId, leagueId: league.leagueId });
    for (const { recorded } of matches) await t.mutation(internal.e2e.matchSteps.goLive, { match: recorded! });
    await t.mutation(internal.table.liveScores.scoreLeague, { leagueId: league.leagueId, gameweeks: [1] });

    const [live] = await rowsIn("liveScores");
    await runsOut(t);
    if (live.teams.kind !== "scored") throw new Error("the live gameweek wasn't scored");
    expect(live.teams.scores).toHaveLength(league.teams.length);
    expect(live.teams.scores.some(({ points }) => points > 0)).toBe(true);
    await scoredFromRecording(league, 1);
  });

  test("shows a match nobody recorded played in as 0-0, with no stats read for it", async () => {
    const [{ fixtureId }] = matchesOf(1);
    await t.mutation(internal.e2e.matchSteps.goLive, { match: { fixtureId, homeGoals: 0, awayGoals: 0, records: [] } });
    const { matchScores, liveMatchPrints } = await everyRow(t);
    expect(matchScores).toMatchObject([{ fixtureId, state: "live", homeGoals: 0, awayGoals: 0 }]);
    expect(liveMatchPrints).toEqual([]);
  });

  test("picks the lineup of a team on Away mode before anything is scored, and only once", async () => {
    const [annsTeam] = league.teams;
    await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId: league.leagueId, teamId: annsTeam, on: true });
    await play();
    expect(await autoTeamRuns()).toBe(1);
    const lineup = await t.run(async (ctx) => (await ctx.db.query("lineups").collect()).find(({ teamId }) => teamId === annsTeam));
    expect(lineup).toBeDefined();
    await scoredFromRecording(league, 1);
  });

  test("asks for no auto team in a league whose own deadline had passed already", async () => {
    const early = await draftedLeague(t, "Early League");
    const passedAt = Date.now() - HOUR_MS;
    await t.run((ctx) => ctx.db.insert("passedDeadlines", { leagueId: early.leagueId, gameweek: 1, deadline: passedAt, recordedAt: passedAt }));
    await play();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect(await autoTeamRuns()).toBe(1);
  });

  test("settles a bid for a player dropped a minute ago, his 24 hours not up", async () => {
    const [annsTeam, bobsTeam] = league.teams;
    const [wanted] = league.squads[1];
    const [goes] = league.squads[0];
    await (await actingAs(t, BOB)).mutation(api.waivers.waivers.drop, { leagueId: league.leagueId, playerId: wanted });
    await (await actingAs(t, ANN)).mutation(api.waivers.waiverClaims.putIn, { leagueId: league.leagueId, playerId: wanted, dropPlayerId: goes });
    await play();
    expect(await squadHeld(t, annsTeam)).toContain(wanted);
    expect(await squadHeld(t, annsTeam)).not.toContain(goes);
    expect(await squadHeld(t, bobsTeam)).not.toContain(wanted);
    // Decided once full time had come: neither man's gameweek 1 changed hands.
    await scoredFromRecording(league, 1);
  });

  test("again plays the gameweek after, until none is left", { timeout: HELD_GAMEWEEKS * SLOW_TEST.timeout }, async () => {
    for (let gameweek = 1; gameweek <= HELD_GAMEWEEKS; gameweek += 1) {
      await clockRunsTo(t, Date.now() + HOUR_MS);
      expect(await play()).toEqual({ gameweek });
      expect(await latestRun(t)).toEqual({ gameweek, ...done });
      await scoredFromRecording(league, gameweek);
    }
    await expectRefused(pressPlay(t), noDeadlineToComeRefusal);
    expect(await failedJobs(t)).toEqual([]);
  });

  test("still settles bids after Settle bids made a run for a time to come", async () => {
    await (await asAdmin(t)).mutation(api.admin.testMode.nextWaiverRun, { leagueId: league.leagueId });
    await runsOut(t);
    const [before] = await rowsIn("waiverOrders");
    expect(before.ranAt).toBeGreaterThan(Date.now());
    await play();
    expect((await latestRun(t))?.leaguesLeft).toEqual([]);
    const [after] = await rowsIn("waiverOrders");
    expect(after.madeAt).toBeLessThan(before.ranAt);
    expect(after.backOnWaivers).toBeDefined();
  });

  test("leaves a league with no team, and one still to draft, out of what didn't settle", async () => {
    await adminCreatesLeague(t, 4, "Empty League");
    const undrafted = await draftedLeague(t, "Undrafted League");
    await t.run(async (ctx) => {
      for (const { _id, leagueId } of await ctx.db.query("drafts").collect()) if (leagueId === undrafted.leagueId) await ctx.db.delete("drafts", _id);
    });
    await play();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
  });
});

/** How often the auto team was asked for: each time asks for the deadline's letters once. */
const autoTeamRuns = () => t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ name }) => name === "mail/deadlineLetter:keepStood").length);

test("S20.46: each player's record is the one he had last season, in his own club's match, and nobody else has one", async () => {
  await play();
  const recorded = await recordedStats(t, 1);
  const matches = new Map(matchesOf(1).map((match) => [match.fixtureId, match]));
  const played = await t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).filter(({ fixtureId }) => matches.has(fixtureId)));
  expect(played).toHaveLength(recorded.size);
  for (const { playerId, fixtureId, started, played: cameOn, stats, clubId, state } of played) {
    const then = recorded.get(playerId)!;
    expect({ started, cameOn, stats }).toEqual({ started: then.started, cameOn: then.played, stats: then.stats });
    const { homeClubId, awayClubId } = matches.get(fixtureId)!;
    expect([homeClubId, awayClubId]).toContain(clubId);
    expect(state).toBe("locked");
  }
});

test("S20.46: a man whose club plays twice does what he did in the match that was to kick off first", async () => {
  // The match stored first now kicks off second, and the club at home in it plays in both.
  const [second, first] = matchesOf(1);
  const club = second.homeClubId;
  await t.run(async (ctx) => {
    for (const { _id, fixtureId } of await ctx.db.query("fixtures").collect()) {
      if (fixtureId === second.fixtureId) await ctx.db.patch("fixtures", _id, { kickoff: first.kickoff });
      if (fixtureId === first.fixtureId) await ctx.db.patch("fixtures", _id, { kickoff: second.kickoff, homeClubId: club });
    }
  });
  await play();
  const played = (await rowsIn("playerMatchStats")).filter(({ fixtureId, clubId }) => clubId === club && [first.fixtureId, second.fixtureId].includes(fixtureId));
  expect(new Set(played.map(({ fixtureId }) => fixtureId))).toEqual(new Set([first.fixtureId]));
});

test("S20.47: no recap is asked for, as each is a paid call", async () => {
  const claude = fakeClaude();
  await play();
  expect((await storedScores(t, league.leagueId, 1)).size).toBe(4);
  expect(claude.asked).toEqual([]);
  expect(await rowsIn("recaps")).toEqual([]);
  expect((await lettersTo(t, ANN)).filter(({ subject }) => subject.includes("recap"))).toEqual([]);
});

test("S20.47: the test-only setting turned off part-way stops the run, with no match ended and no recap", async () => {
  const claude = fakeClaude();
  silenceConsoleError();
  await pressPlay(t);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  await runsOut(t);
  expect(await rowsIn("matchScores")).toEqual([]);
  expect(await rowsIn("recaps")).toEqual([]);
  expect(claude.asked).toEqual([]);
});

describe("S20.50: a run that stops part-way", () => {
  /** A man no recording has, said to have played, so his match can't be finished. */
  const STRAY = 999_999;
  const strayIn = (fixtureId: number) => t.run((ctx) => ctx.db.insert("playerMatchStats", { ...completeRecord(STRAY, fixtureId, { [GOALS]: 1 }), state: "provisional" }));
  const strayGoes = () =>
    t.run(async (ctx) => {
      for (const row of await ctx.db.query("playerMatchStats").collect()) if (row.playerId === STRAY) await ctx.db.delete("playerMatchStats", row._id);
    });

  test("says so, and pressing again carries it on, scoring nobody twice", async () => {
    silenceConsoleError();
    const second = matchesOf(1)[1].fixtureId;
    await strayIn(second);
    await play();
    expect(await latestRun(t)).toMatchObject({ gameweek: 1, state: "stopped", matchesEnded: 1, problem: expect.stringContaining("couldn't be finished") });
    expect(await storedScores(t, league.leagueId, 1)).toEqual(new Map());

    await strayGoes();
    expect(await play()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    await scoredFromRecording(league, 1);
    expect(await autoTeamRuns()).toBe(1);
    const totals = await t.run((ctx) => ctx.db.query("playerSeasonStats").collect());
    const recorded = await recordedStats(t, 1);
    for (const { playerId, season, stats } of totals) if (season === RECORDED_SEASON + 1) expect(stats[GOALS] ?? 0).toBe(recorded.get(playerId)!.stats[GOALS] ?? 0);
  });

  /** Pressed, its job lost, as when a deploy kills it, so a test takes its steps itself. */
  async function pressedAndLost() {
    await pressPlay(t);
    const [job] = await pendingJobs(t, internal.e2e.gameweekRun.run);
    await t.run((ctx) => ctx.scheduler.cancel(job._id));
    const [{ _id }] = await rowsIn("testGameweeks");
    return _id;
  }

  test("just after a league's deadline, asks for its auto team no second time", async () => {
    const runId = await pressedAndLost();
    await t.mutation(internal.e2e.gameweekRun.keepDeadline, { runId, leagueId: league.leagueId });
    expect(await autoTeamRuns()).toBe(1);
    await clockRunsTo(t, Date.now() + STALE_AFTER_MS);
    await play();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
    expect(await autoTeamRuns()).toBe(1);
  });

  test("still taking steps two minutes in, isn't started a second time", async () => {
    const runId = await pressedAndLost();
    const most = STALE_AFTER_MS - MINUTE_MS;
    await clockRunsTo(t, Date.now() + most);
    await t.mutation(internal.e2e.gameweekRun.moved, { runId, leaguesLeft: [] });
    await clockRunsTo(t, Date.now() + most);
    await expectRefused(pressPlay(t), startRefusals.alreadyPlaying(1));
  });

  test("still names, once carried on, a league whose deadline step failed before it stopped", async () => {
    silenceConsoleError();
    const second = matchesOf(1)[1].fixtureId;
    await strayIn(second);
    await pressPlay(t);
    // A second row for its deadline, as only one written by hand can be: it can't be read.
    const [{ _id, _creationTime, ...deadline }] = await rowsIn("passedDeadlines");
    const twin = await t.run((ctx) => ctx.db.insert("passedDeadlines", deadline));
    await runsOut(t);
    expect(await latestRun(t)).toMatchObject({ state: "stopped", leaguesLeft: [LEAGUE_NAME] });

    await strayGoes();
    await t.run((ctx) => ctx.db.delete("passedDeadlines", twin));
    await play();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done, leaguesLeft: [LEAGUE_NAME] });
  });

  test("its job dead, is carried on two minutes after its last step, and not before", async () => {
    await pressedAndLost();
    await expectRefused(pressPlay(t), startRefusals.alreadyPlaying(1));
    await clockRunsTo(t, Date.now() + STALE_AFTER_MS);
    expect(await play()).toEqual({ gameweek: 1 });
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
  });

  test("one league's fault is named, and the others play on", async () => {
    silenceConsoleError();
    const broken = await draftedLeague(t, "Broken League");
    // Two drafts, as only a row written by hand can leave it: whether its draft is over can't be read.
    await t.run((ctx) => ctx.db.insert("drafts", { leagueId: broken.leagueId }));
    await play();
    expect(await latestRun(t)).toEqual({ gameweek: 1, ...done, leaguesLeft: ["Broken League"] });
    await scoredFromRecording(league, 1);
  });
});

test("S20.50: two presses at once play one gameweek", async () => {
  await pressPlay(t);
  await expectRefused(pressPlay(t), startRefusals.alreadyPlaying(1));
  await runsOut(t);
  expect(await rowsIn("testGameweeks")).toHaveLength(1);
  expect(await latestRun(t)).toEqual({ gameweek: 1, ...done });
});

describe("S20.50: it refuses, and nothing moves", () => {
  async function refusedAsIs(reason: string) {
    await asAdmin(t);
    const before = await everyRow(t);
    await expectRefused(pressPlay(t), reason);
    expect(await everyRow(t)).toEqual(before);
  }
  const nextDeadline = async () => (await asAdmin(t)).mutation(api.admin.testMode.nextDeadline, {});
  const recordedMatches = matchesOf(1, seasonBefore).map(({ fixtureId }) => fixtureId);
  const statusOfMatches = (codes: number[]) => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").collect()).filter(({ fixtureId }) => codes.includes(fixtureId)));

  test("with a gameweek under way", async () => {
    await nextDeadline();
    await refusedAsIs(startRefusals.stillPlaying(1));
  });

  test("with a gameweek under way whose real results are still to load", async () => {
    await nextDeadline();
    await clockRunsTo(t, Date.now() + LIVE_WINDOW_MS + HOUR_MS);
    await refusedAsIs(startRefusals.resultsMissing(1));
  });

  test("with nothing recorded last season", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("fixtures").collect()) if (row.droppedAt !== undefined && row.gameweek === 1) await ctx.db.delete("fixtures", row._id);
    });
    await refusedAsIs(recordingRefusals.none(1));
  });

  test("with last season's gameweek only part loaded", async () => {
    const [status] = await statusOfMatches([recordedMatches[2]]);
    await t.run((ctx) => ctx.db.delete("matchStatsStatus", status._id));
    await refusedAsIs(recordingRefusals.notWhole(1));
  });

  test("anyone but the admin, and everyone with the test-only setting off", async () => {
    await expectRefused((await actingAs(t, ANN)).mutation(api.admin.testGameweek.play, {}), refusals.notAdmin);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    const before = await rowsIn("fixtures");
    await expect(pressPlay(t)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
    expect(await rowsIn("fixtures")).toEqual(before);
    expect(await rowsIn("testGameweeks")).toEqual([]);
    await expect(latestRun(t)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  });
});

test("S20.47: a real sync after it leaves the gameweek as it was played", async () => {
  await play();
  const now = async () => {
    const { fixtures, matchScores, playerMatchStats, finalScores } = await everyRow(t);
    return { fixtures, matchScores, playerMatchStats, finalScores };
  };
  const before = await now();
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: matchesOf(1) });
  await runsOut(t);
  expect(await now()).toEqual(before);
  expect(await play()).toEqual({ gameweek: 2 });
});
