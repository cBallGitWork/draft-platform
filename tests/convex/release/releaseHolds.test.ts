import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { LIVE_WINDOW_MS } from "../../../convex/football/feed/dueMatches";
import { writeScore } from "../../../convex/football/matches/matchScores";
import { KICKOFF_GAP_MS } from "../../../convex/release/releaseHolds";
import { PREMIER_LEAGUE, SCOTTISH_PREMIERSHIP } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { GAMEWEEK, OPENER, deadlineBefore, heldOpener, leagueId, markOpenerDropped, t, useDeadlineRecorderDeployment } from "../../support/convex/deadlineRecorder.harness";
import { draftStarted, LIVE_DRAFT_ROUNDS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";

// What holds the morning's move up to live (spec/20; #2877, #4172): a match on or about to kick off, a
// draft scheduled for the day or still running, or a league's first deadline that day.
// scripts/promote.mjs reads it.

useDeadlineRecorderDeployment();

const holdsAt = (now: number) => t.query(internal.release.releaseHolds.today, { now });
const NONE = { matchesOn: 0, matchesSoon: 0, draftsToday: 0, draftsRunning: 0, firstDeadlinesToday: 0 };
const FIRST_DEADLINE = deadlineBefore(OPENER);

/** Gameweek 8's opener, alone at its kickoff, read in `state` at `readAt`. */
const openerRead = async (state: "live" | "halfTime" | "fullTime", readAt: number) => {
  const { code: fixtureCode } = await heldOpener();
  const score = { fixtureCode, state, homeGoals: 1, awayGoals: 0, minutes: null, readBy: "live" as const, competition: PREMIER_LEAGUE, readAt };
  await t.run((ctx) => writeScore(ctx, score));
};
const matchesAt = async (now: number) => {
  const { matchesOn, matchesSoon } = await holdsAt(now);
  return { matchesOn, matchesSoon };
};
const NO_MATCH = { matchesOn: 0, matchesSoon: 0 };

test("a match is on while started and not finished, or kicking off within the gap", async () => {
  expect(await matchesAt(OPENER - KICKOFF_GAP_MS - MINUTE_MS)).toEqual(NO_MATCH);
  expect(await matchesAt(OPENER - KICKOFF_GAP_MS)).toEqual({ matchesOn: 0, matchesSoon: 1 });
  expect(await matchesAt(OPENER - MINUTE_MS)).toEqual({ matchesOn: 0, matchesSoon: 1 });
  for (const state of ["live", "halfTime"] as const) {
    await openerRead(state, OPENER + HOUR_MS);
    expect(await matchesAt(OPENER + HOUR_MS)).toEqual({ matchesOn: 1, matchesSoon: 0 });
  }
  await openerRead("fullTime", OPENER + 2 * HOUR_MS);
  expect(await matchesAt(OPENER + 2 * HOUR_MS)).toEqual(NO_MATCH);
});

test("a match past its kickoff that no read has marked started is on, for as long as a match is read live (S20.20)", async () => {
  expect(await matchesAt(OPENER)).toMatchObject({ matchesOn: 1 });
  expect(await matchesAt(OPENER + LIVE_WINDOW_MS)).toMatchObject({ matchesOn: 1 });
  expect(await matchesAt(OPENER + LIVE_WINDOW_MS + 1)).toEqual(NO_MATCH);
});

test("a match the feed dropped, or another competition's, holds nothing", async () => {
  await t.run(async (ctx) => {
    const opener = (await ctx.db.query("fixtures").collect()).find(({ kickoff }) => kickoff === OPENER)!;
    await ctx.db.patch("fixtures", opener._id, { competition: SCOTTISH_PREMIERSHIP });
  });
  expect(await matchesAt(OPENER + MINUTE_MS)).toEqual(NO_MATCH);
  await t.run(async (ctx) => {
    const opener = (await ctx.db.query("fixtures").collect()).find(({ kickoff }) => kickoff === OPENER)!;
    await ctx.db.patch("fixtures", opener._id, { competition: PREMIER_LEAGUE });
  });
  expect(await matchesAt(OPENER + MINUTE_MS)).toMatchObject({ matchesOn: 1 });
  await markOpenerDropped();
  expect(await matchesAt(OPENER + MINUTE_MS)).toEqual(NO_MATCH);
});

test("the live tick's read, which promote.mjs falls back on, names the same matches (#4172)", async () => {
  const tickAt = async (now: number) => {
    const { matches, sheets } = await t.query(internal.football.feed.sportmonksLive.live, { now });
    return { matchesOn: matches.length, matchesSoon: sheets.length };
  };
  for (const now of [OPENER - KICKOFF_GAP_MS - MINUTE_MS, OPENER - KICKOFF_GAP_MS, OPENER, OPENER + HOUR_MS]) expect(await tickAt(now)).toEqual(await matchesAt(now));
});

test("a draft set to start that day holds it, and only that day (S20.33)", async () => {
  await t.run((ctx) => ctx.db.insert("drafts", { leagueId, startsAt: OPENER + DAY_MS }));
  expect(await holdsAt(OPENER + DAY_MS - HOUR_MS)).toMatchObject({ draftsToday: 1, draftsRunning: 0 });
  expect(await holdsAt(OPENER + 3 * DAY_MS)).toMatchObject({ draftsToday: 0 });
});

test("a draft still running holds it, paused too, and one that's over doesn't (S20.33)", async () => {
  const now = OPENER + 3 * DAY_MS;
  await draftStarted(t, leagueId, [], LIVE_DRAFT_ROUNDS);
  // over: no pick on the clock
  expect(await holdsAt(now)).toMatchObject({ draftsRunning: 0 });
  await t.run(async (ctx) => {
    const draft = (await ctx.db.query("drafts").first())!;
    await ctx.db.patch("drafts", draft._id, { clock: { pick: 1, startsAt: now, endsAt: now, paused: { at: now, pickSeconds: SHORT_PICK_SECONDS } } });
  });
  expect(await holdsAt(now)).toMatchObject({ draftsRunning: 1 });
});

test("the day of a league's first deadline, its scoring start's, holds it (S20.33)", async () => {
  await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: GAMEWEEK }));
  expect(await holdsAt(FIRST_DEADLINE - HOUR_MS)).toEqual({ ...NONE, firstDeadlinesToday: 1 });
  expect(await holdsAt(FIRST_DEADLINE - 2 * DAY_MS)).toEqual(NONE);
  // a later gameweek's deadline is no first deadline
  await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: GAMEWEEK - 1 }));
  expect(await holdsAt(FIRST_DEADLINE - HOUR_MS)).toEqual(NONE);
});
