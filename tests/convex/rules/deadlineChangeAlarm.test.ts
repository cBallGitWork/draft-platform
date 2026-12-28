import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { changeRules, holdGameweeks, rulesWith } from "../../support/convex/leagueRules.harness";
import { adminCreatesLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { clockRunsTo, pendingJobs } from "../../support/convex/test.harness";

// The deadline alarm runs the auto team at the deadline (spec/09 S09.3). A commissioner who
// brings the deadline earlier on the day brings the alarm with it, as a match moved does (#4143).

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
});

const alarms = async () => (await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines)).map((job) => job.scheduledTime);

test("S09.3 S03.11 a deadline brought earlier on the day moves the one alarm to it, and the gameweek begins then", async () => {
  const kickoff = Date.now() + 6 * HOUR_MS;
  await holdGameweeks(t, { next: 9, kicksOffIn: 6 * HOUR_MS });
  const leagueId = await adminCreatesLeague(t);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  const [oldAlarm] = await alarms();
  expect(oldAlarm).toBeGreaterThan(kickoff - 4 * HOUR_MS);

  const earlier = kickoff - 240 * MINUTE_MS;
  expect(await changeRules(t, leagueId, rulesWith({ deadline: { minutesBeforeFirstKickoff: 240 } }))).toBe(9);
  expect(await alarms()).toEqual([earlier]);

  // At the new deadline the gameweek is recorded as passed, which asks for the auto team.
  await clockRunsTo(t, earlier);
  const passed = await t.run((ctx) => ctx.db.query("passedDeadlines").collect());
  expect(passed.find((row) => row.leagueId === leagueId && row.gameweek === 9)).toMatchObject({ deadline: earlier, recordedAt: earlier });
});

test("S03.11 a deadline put later leaves the alarm where it is, which then sets the next", async () => {
  const kickoff = Date.now() + 6 * HOUR_MS;
  await holdGameweeks(t, { next: 9, kicksOffIn: 6 * HOUR_MS });
  await t.mutation(internal.rules.leagueRules.setDefaults, { rules: rulesWith({ deadline: { minutesBeforeFirstKickoff: 240 } }) });
  const leagueId = await adminCreatesLeague(t);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  expect(await alarms()).toEqual([kickoff - 240 * MINUTE_MS]);

  await changeRules(t, leagueId, rulesWith({ deadline: { minutesBeforeFirstKickoff: 15 } }));
  expect(await alarms()).toEqual([kickoff - 240 * MINUTE_MS]);
});
