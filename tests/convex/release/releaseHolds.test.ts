import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { GAMEWEEK, OPENER, deadlineBefore, leagueId, t, useDeadlineRecorderDeployment } from "../../support/convex/deadlineRecorder.harness";
import { draftStarted, LIVE_DRAFT_ROUNDS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";

// What holds the morning's move up to live besides a match (spec/20; #2877): a draft scheduled for
// the day or still running, or a league's first deadline that day. scripts/promote.mjs reads it.

useDeadlineRecorderDeployment();

const holdsAt = (now: number) => t.query(internal.release.releaseHolds.today, { now });
const NONE = { draftsToday: 0, draftsRunning: 0, firstDeadlinesToday: 0 };
const FIRST_DEADLINE = deadlineBefore(OPENER);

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
