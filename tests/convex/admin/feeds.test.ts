// The feeds page's feeds (#35; spec/15 The admin): when each last arrived, and whether it is late,
// failing or not running yet. A feed that stops silently is the failure to catch.

import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { lateAfterMs, lateAfterSetting, FEED_SCHEDULES, FEEDS } from "../../../convex/football/feed/feedSchedule";
import { RUNS_READ } from "../../../convex/admin/feedStatuses";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, JULY, LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { insertLockedStatus } from "../../support/convex/footballRows.harness";
import { ADMIN, COMMISSIONER, actingAs } from "../../support/convex/leagues.harness";
import { feedAt, feedsAt, holdMatch, holdStatus, recordRun, T0 } from "../../support/convex/feeds.harness";
import { PREMIER_LEAGUE, premierLeagueOn, SCOTTISH } from "../../support/convex/sportmonks.harness";
import { syncRun } from "../../support/convex/seasonSync.harness";
import { recordedOpening } from "../../support/recorded/season.payloads";
import { expectRefused, freshConvex } from "../../support/convex/test.harness";

const SEASON_LATE_AFTER = lateAfterMs(FEED_SCHEDULES.sportmonks);
const LIVE_LATE_AFTER = lateAfterMs(FEED_SCHEDULES.sportmonksLive);
const MATCH_STATS_LATE_AFTER = lateAfterMs(FEED_SCHEDULES.matchStats);
const POSITIONS_LATE_AFTER = lateAfterMs(FEED_SCHEDULES.sportmonksPositions);

test("the page is the admin's alone", async () => {
  const t = freshConvex();
  vi.stubEnv("ADMIN_EMAIL", ADMIN);
  const commissioner = await actingAs(t, COMMISSIONER);
  await expectRefused(commissioner.query(api.admin.feeds.feeds, {}), refusals.notAdmin);
  await expectRefused(commissioner.query(api.admin.feeds.owed, { now: T0 }), refusals.notAdmin);
});

test("with no run on record, every feed is not running yet", async () => {
  const report = await feedsAt(freshConvex(), T0);
  expect(report.feeds.map(({ feed, state, lastRunAt }) => ({ feed, state, lastRunAt }))).toEqual(
    FEEDS.map((feed) => ({ feed, state: "notRunningYet", lastRunAt: null })),
  );
});

test("a six-hourly sync that stops is late once its schedule's interval passes with no success, and fine up to then", async () => {
  vi.useFakeTimers({ now: T0 });
  const t = freshConvex();
  const { ranAt } = await syncRun(t, recordedOpening(), undefined, "cron");

  expect(await feedAt(t, "sportmonks", ranAt + SEASON_LATE_AFTER)).toMatchObject({ state: "fine", lastSuccessAt: ranAt });
  expect(await feedAt(t, "sportmonks", ranAt + SEASON_LATE_AFTER + 1)).toMatchObject({ state: "late", lastSuccessAt: ranAt });
});

test("S15.10: a feed is late past the expected gap the admin set, not its schedule's", async () => {
  const t = freshConvex();
  await t.mutation(internal.admin.platformSettings.setSettings, { [lateAfterSetting("sportmonks")]: 60 });
  await recordRun(t, "sportmonks", T0);

  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS)).toMatchObject({ state: "fine" });
  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS + 1)).toMatchObject({ state: "late" });
  expect(SEASON_LATE_AFTER).toBeGreaterThan(HOUR_MS);
});

test("S15.6: a feed says when he was last emailed about it, another competition's email not its own", async () => {
  const t = freshConvex();
  await t.run((ctx) => ctx.db.insert("feedFailureEmails", { feed: "sportmonks", competition: PREMIER_LEAGUE, emailedAt: T0 - HOUR_MS }));
  await t.run((ctx) => ctx.db.insert("feedFailureEmails", { feed: "teamStats", emailedAt: T0 }));

  expect(await feedAt(t, "sportmonks", T0)).toMatchObject({ competition: "Scottish Premiership", emailedAt: null });
  expect(await feedAt(t, "teamStats", T0)).toMatchObject({ emailedAt: T0 });
});

test("a six-hourly sync that finds no matches in the summer is between seasons, never failing (#66)", async () => {
  vi.useFakeTimers({ now: Date.UTC(2027, JULY, 10) });
  const t = freshConvex();
  const summer = recordedOpening();
  summer.schedule = [];
  const { ranAt } = await syncRun(t, summer, undefined, "cron");

  expect(await feedAt(t, "sportmonks", ranAt)).toMatchObject({ state: "betweenSeasons", lastSuccessAt: ranAt, lastError: null });
});

test("a feed whose last run failed is failing, with its error, and keeps its last success", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonks", T0);
  await recordRun(t, "sportmonks", T0 + HOUR_MS, { error: "Sportmonks answered 503" });

  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS)).toEqual({
    feed: "sportmonks",
    competition: "Scottish Premiership",
    state: "failing",
    stateSince: T0 + HOUR_MS,
    lastRunAt: T0 + HOUR_MS,
    lastSuccessAt: T0,
    lastError: { at: T0 + HOUR_MS, error: "Sportmonks answered 503", matches: [] },
    emailedAt: null,
  });
});

test("a feed failing run after run says since the first, and one failing before that was kept says none", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonks", T0);
  await recordRun(t, "sportmonks", T0 + HOUR_MS, { error: "Sportmonks answered 503" });
  await recordRun(t, "sportmonks", T0 + 2 * HOUR_MS, { error: "Sportmonks answered 503" });
  expect(await feedAt(t, "sportmonks", T0 + 2 * HOUR_MS)).toMatchObject({ state: "failing", stateSince: T0 + HOUR_MS });

  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("feedStatuses").collect()) await ctx.db.patch("feedStatuses", row._id, { failingSince: undefined });
  });
  await recordRun(t, "sportmonks", T0 + 3 * HOUR_MS, { error: "Sportmonks answered 503" });
  expect(await feedAt(t, "sportmonks", T0 + 3 * HOUR_MS)).toMatchObject({ state: "failing", stateSince: null });
});

test("a late feed says since when it was due", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonks", T0);
  const due = T0 + lateAfterMs(FEED_SCHEDULES.sportmonks);
  expect(await feedAt(t, "sportmonks", due)).toMatchObject({ state: "fine", stateSince: null });
  expect(await feedAt(t, "sportmonks", due + 1)).toMatchObject({ state: "late", stateSince: due });
});

test("S15.5: a failed match's error names the match, for its link", async () => {
  const t = freshConvex();
  // The match page shows only the Premier League's, so another competition's gets no link.
  await holdMatch(t, 1, T0, PREMIER_LEAGUE);
  await recordRun(t, "sportmonksLive", T0, { matchError: "the goals sent for Hull City add up to 1" });

  expect((await feedAt(t, "sportmonksLive", T0)).lastError).toMatchObject({ matches: [{ fixtureCode: 1, match: { home: "Hull City", away: "Everton" } }] });
});

test("a feed fine again after a failure still shows the error", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonks", T0, { error: "Sportmonks answered 503" });
  await recordRun(t, "sportmonks", T0 + HOUR_MS);

  expect(await feedAt(t, "sportmonks", T0 + HOUR_MS)).toMatchObject({
    state: "fine",
    lastSuccessAt: T0 + HOUR_MS,
    lastError: { at: T0, error: "Sportmonks answered 503" },
  });
});

test("a run whose every match failed is a failure, though the run itself finished", async () => {
  const t = freshConvex();
  await recordRun(t, "matchStats", T0, { matchError: "gameweek 8's reads failed" });

  expect(await feedAt(t, "matchStats", T0)).toMatchObject({ state: "failing", lastSuccessAt: null, lastError: { error: "gameweek 8's reads failed" } });
});

test("a run with matches' score problems is failing, every problem in its last error, as a failed match is (S15.1, S15.5, #904)", async () => {
  const t = freshConvex();
  const problems = ["Sportmonks sent no home score for match 1 at fullTime", "Sportmonks sent state 99 for match 2"];
  const scores = { received: 2, written: 0, problems: problems.map((problem, fixtureCode) => ({ fixtureCode, problem })) };
  const none = { received: 0, inserted: 0, updated: 0 };
  const writes = { clubs: none, players: none, fixtures: none, rounds: none };
  await t.run((ctx) => ctx.db.insert("sportmonksSyncs", { competition: SCOTTISH, trigger: "cron", ranAt: T0, outcome: { ok: true, ...writes, scores } }));

  expect(await feedAt(t, "sportmonks", T0)).toMatchObject({
    state: "failing",
    lastSuccessAt: null,
    lastError: { at: T0, error: `${problems[0]} and ${problems[1]}` },
  });
});

test("each Sportmonks competition that is on is its own row, judged by its own runs alone (#1414)", async () => {
  const t = freshConvex();
  await t.run(async (ctx) => {
    await ctx.db.insert("sportmonksCompetitions", { name: "Scottish Premiership", competition: 501, on: true });
    await ctx.db.insert("sportmonksCompetitions", { name: "Premier League", competition: 8, on: true });
    await ctx.db.insert("sportmonksCompetitions", { name: "Serie A", competition: 384, on: false }); // one-home-ok: the competition, not its YouTube channel
  });
  await recordRun(t, "sportmonks", T0);
  await t.run((ctx) => ctx.db.insert("sportmonksSyncs", { competition: 8, trigger: "cron", ranAt: T0, outcome: { ok: false, error: "answered 403" } }));

  const rows = (await feedsAt(t, T0)).feeds.filter(({ feed }) => feed === "sportmonks");
  expect(rows.map(({ competition, state }) => ({ competition, state }))).toEqual([
    { competition: "Scottish Premiership", state: "fine" },
    { competition: "Premier League", state: "failing" },
  ]);
});

// Daily at 06:00 UK (#1194): across a clock change two runs are 25 hours apart, still on time.
test("the positions sync is late once a day and its grace pass with no success, and fine up to then", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksPositions", T0);

  expect(await feedAt(t, "sportmonksPositions", T0 + 25 * HOUR_MS)).toMatchObject({ state: "fine", lastSuccessAt: T0 });
  expect(await feedAt(t, "sportmonksPositions", T0 + POSITIONS_LATE_AFTER + 1)).toMatchObject({ state: "late", lastSuccessAt: T0 });
});

// One on but not read for positions owes no run, so a row for it would be late for ever.
test("S20.39 the positions read has a row for each competition on and marked for it, never one that is only on", async () => {
  const t = freshConvex();
  await t.run(async (ctx) => {
    await ctx.db.insert("sportmonksCompetitions", { name: "Premier League", competition: PREMIER_LEAGUE, on: true, positionsRead: true }); // one-home-ok: a competitions row's name, as the list holds it
    await ctx.db.insert("sportmonksCompetitions", { name: "Scottish Premiership", competition: SCOTTISH, on: true });
  });
  const rows = (await feedsAt(t, T0)).feeds.filter(({ feed }) => feed === "sportmonksPositions");
  expect(rows.map(({ competition }) => competition)).toEqual(["Premier League"]); // one-home-ok: as above
});

// A late-stats run with no match due writes no row (#2002), so late stats owe a run only while a
// match this season is past full time and not locked: a quiet week is never late.
test("late stats that stop while a match is unlocked are late once their 10-minute schedule passes with no success, and fine up to then", async () => {
  const t = freshConvex();
  await recordRun(t, "matchStats", T0);
  await holdStatus(t, 1, T0 - HOUR_MS, "complete", SCOTTISH);

  expect(await feedAt(t, "matchStats", T0 + MATCH_STATS_LATE_AFTER)).toMatchObject({ state: "fine", lastSuccessAt: T0 });
  expect(await feedAt(t, "matchStats", T0 + MATCH_STATS_LATE_AFTER + 1)).toMatchObject({ state: "late", lastSuccessAt: T0 });
});

test("with every match locked, late stats owe nothing, so they are fine however long since their last run", async () => {
  const t = freshConvex();
  await recordRun(t, "matchStats", T0);
  await t.run((ctx) => insertLockedStatus(ctx, 1, T0 - HOUR_MS));

  expect(await feedAt(t, "matchStats", T0 + WEEK_MS)).toMatchObject({ state: "fine", lastSuccessAt: T0 });
});

test("S20.39: each competition's late stats owe a run for its own unlocked matches alone, and one that is off for none", async () => {
  const t = freshConvex();
  await premierLeagueOn(t);
  await holdStatus(t, 1, T0, "provisional", PREMIER_LEAGUE);
  const statesAt = async (now: number) => (await feedsAt(t, now)).feeds.filter(({ feed }) => feed === "matchStats").map(({ competition, state }) => [competition, state]);

  expect(await statesAt(T0 + MATCH_STATS_LATE_AFTER)).toEqual([["Scottish Premiership", "notRunningYet"], ["Premier League", "notRunningYet"]]);
  expect(await statesAt(T0 + MATCH_STATS_LATE_AFTER + 1)).toEqual([["Scottish Premiership", "notRunningYet"], ["Premier League", "late"]]);

  await holdStatus(t, 2, T0, "provisional", SCOTTISH);
  await t.run(async (ctx) => {
    const scottish = await ctx.db.query("sportmonksCompetitions").withIndex("by_competition", (q) => q.eq("competition", SCOTTISH)).unique();
    await ctx.db.patch("sportmonksCompetitions", scottish!._id, { on: false });
  });
  expect(await statesAt(T0 + WEEK_MS)).toEqual([["Premier League", "late"]]);
});

test("a match newly at full time is owed from its full time, not from the last quiet run", async () => {
  const t = freshConvex();
  await recordRun(t, "matchStats", T0);
  const fullTime = T0 + WEEK_MS;
  await holdStatus(t, 1, fullTime, "provisional", SCOTTISH);

  expect(await feedAt(t, "matchStats", fullTime + MATCH_STATS_LATE_AFTER)).toMatchObject({ state: "fine" });
  expect(await feedAt(t, "matchStats", fullTime + MATCH_STATS_LATE_AFTER + 1)).toMatchObject({ state: "late" });
});

test("a success further back than the runs read is not found, and the feed is failing", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksLive", T0);
  for (let minute = 1; minute <= RUNS_READ; minute += 1) {
    await recordRun(t, "sportmonksLive", T0 + minute * MINUTE_MS, { error: "refused" });
  }
  expect(await feedAt(t, "sportmonksLive", T0 + RUNS_READ * MINUTE_MS)).toMatchObject({ state: "failing", lastSuccessAt: null });
});

test("between matches the live tick owes nothing, so it is fine however long since its last tick", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksLive", T0);
  await holdMatch(t, 1, T0 + 24 * HOUR_MS);

  expect(await feedAt(t, "sportmonksLive", T0 + 24 * HOUR_MS - 1)).toMatchObject({ state: "fine", lastSuccessAt: T0 });
});

test("during a match the live tick is late once its interval passes with no success since kickoff", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksLive", T0); // the last match's
  const kickoff = T0 + 24 * HOUR_MS;
  await holdMatch(t, 1, kickoff);

  expect((await feedAt(t, "sportmonksLive", kickoff + LIVE_LATE_AFTER)).state).toBe("fine");
  expect((await feedAt(t, "sportmonksLive", kickoff + LIVE_LATE_AFTER + 1)).state).toBe("late");

  await recordRun(t, "sportmonksLive", kickoff + 20 * MINUTE_MS);
  expect((await feedAt(t, "sportmonksLive", kickoff + 20 * MINUTE_MS + LIVE_LATE_AFTER)).state).toBe("fine");
  expect((await feedAt(t, "sportmonksLive", kickoff + 20 * MINUTE_MS + LIVE_LATE_AFTER + 1)).state).toBe("late");
});

test("a live tick that has never run is late once a match is under way past its interval", async () => {
  const t = freshConvex();
  await holdMatch(t, 1, T0);

  expect((await feedAt(t, "sportmonksLive", T0 + LIVE_LATE_AFTER)).state).toBe("notRunningYet");
  expect((await feedAt(t, "sportmonksLive", T0 + LIVE_LATE_AFTER + 1)).state).toBe("late");
});

test("a match complete at full time is no longer live, so the tick owes nothing for it", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksLive", T0);
  await holdMatch(t, 1, T0);
  await holdStatus(t, 1, T0 + 2 * HOUR_MS, "complete", SCOTTISH);

  expect((await feedAt(t, "sportmonksLive", T0 + 3 * HOUR_MS)).state).toBe("fine");
});

// The live tick's side reads (#522): each its own feed, owed only while it has a match to read.

test("during a match its team stats and threshold lines are late as the live tick is, and owe nothing between matches", async () => {
  const t = freshConvex();
  const kickoff = T0 + 24 * HOUR_MS;
  await holdMatch(t, 1, kickoff, PREMIER_LEAGUE);
  // Sportmonks' tick stores both (#3457, #1426), so they are owed for a match it reads.
  await premierLeagueOn(t);
  for (const feed of ["teamStats", "thresholdSteps"] as const) {
    await recordRun(t, feed, T0); // the last match's
    expect((await feedAt(t, feed, kickoff - 1)).state).toBe("fine");
    expect((await feedAt(t, feed, kickoff + LIVE_LATE_AFTER)).state).toBe("fine");
    expect((await feedAt(t, feed, kickoff + LIVE_LATE_AFTER + 1)).state).toBe("late");
  }
  // With Sportmonks reading no competition, its tick owes neither.
  await t.run(async (ctx) => {
    for (const { _id } of await ctx.db.query("sportmonksCompetitions").collect()) await ctx.db.patch("sportmonksCompetitions", _id, { on: false });
  });
  for (const feed of ["teamStats", "thresholdSteps"] as const) expect((await feedAt(t, feed, kickoff + LIVE_LATE_AFTER + 1)).state).toBe("fine");
});

test("S20.39: a Scottish match being played owes no team stats or threshold lines, as Sportmonks' tick looks for the Premier League's alone", async () => {
  const t = freshConvex();
  await premierLeagueOn(t);
  for (const feed of ["teamStats", "thresholdSteps"] as const) await recordRun(t, feed, T0 - WEEK_MS);
  await holdMatch(t, 1, T0);

  expect((await feedAt(t, "sportmonksLive", T0 + LIVE_LATE_AFTER + 1)).state).toBe("late");
  for (const feed of ["teamStats", "thresholdSteps"] as const) expect((await feedAt(t, feed, T0 + LIVE_LATE_AFTER + 1)).state).toBe("fine");
});

test("the team sheets are owed from an hour before a kickoff, and late once the tick's interval passes with no success", async () => {
  const t = freshConvex();
  const kickoff = T0 + 24 * HOUR_MS;
  const sheetsOpen = kickoff - LINEUPS_OUT_BEFORE_KICKOFF_MS;
  await premierLeagueOn(t);
  await recordRun(t, "teamSheets", T0);
  await holdMatch(t, 1, kickoff, PREMIER_LEAGUE);

  expect((await feedAt(t, "teamSheets", sheetsOpen - 1)).state).toBe("fine");
  expect((await feedAt(t, "teamSheets", sheetsOpen + LIVE_LATE_AFTER)).state).toBe("fine");
  expect((await feedAt(t, "teamSheets", sheetsOpen + LIVE_LATE_AFTER + 1)).state).toBe("late");
  await recordRun(t, "teamSheets", sheetsOpen + 10 * MINUTE_MS);
  expect((await feedAt(t, "teamSheets", sheetsOpen + 10 * MINUTE_MS + LIVE_LATE_AFTER)).state).toBe("fine");
  // From kickoff the match's records carry its sheets, so the sheets owe nothing more.
  expect((await feedAt(t, "teamSheets", kickoff + LIVE_LATE_AFTER)).state).toBe("fine");
});

test("a side read's failed match fails its own feed, never the live tick's", async () => {
  const t = freshConvex();
  await recordRun(t, "sportmonksLive", T0);
  await recordRun(t, "teamStats", T0, { matchError: "Sportmonks answered 503" });

  expect(await feedAt(t, "teamStats", T0)).toMatchObject({ state: "failing", lastError: { at: T0, error: "Sportmonks answered 503" } });
  expect(await feedAt(t, "sportmonksLive", T0)).toMatchObject({ state: "fine", lastError: null });
});
