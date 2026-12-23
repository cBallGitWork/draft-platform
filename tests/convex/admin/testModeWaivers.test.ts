import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { clockHourOf } from "../../../convex/home/homeAt";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { HOUR_MS } from "../../../convex/shared/time";
import { firstRunFrom, latestRunAt } from "../../../convex/waivers/waiverTimes";
import { changeRules, HELD_FIRST_RULES, rulesWith } from "../../support/convex/leagueRules.harness";
import { actingAs, BOB } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { pendingJobs } from "../../support/convex/test.harness";
import { NEXT, runTimeAt, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// Test mode's "Next waiver run" on the server (spec/20 S20.24, S20.26; #3083): the league's waivers
// run as at its next run time, through the e2e waivers job, and only with the test-only setting.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
  // Over by the next run time, so the run falls outside the lock.
  for (const gameweek of [NEXT, NEXT + 1]) await w.matchIs(gameweek, "fullTime");
});

const nextWaiverRun = async () => (await asAdmin(w.t)).mutation(api.admin.testMode.nextWaiverRun, { leagueId: w.leagueId });

test("S20.26: next waiver run runs the league's waivers at its next run time, and a waiting claim is decided", async () => {
  await w.onWaivers([SAKA]);
  await w.claim(BOB, SAKA);

  const at = firstRunFrom(FIRST_RULES.waivers.runs, Date.now());
  expect(await nextWaiverRun()).toBe(at);
  const [running] = await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries);
  expect(running.args[0]).toMatchObject({ leagueId: w.leagueId, at });
  await w.t.action(internal.waivers.waiverRunRetries.runWithRetries, running.args[0] as { leagueId: Id<"leagues">; at: number; backFrom: number | null });

  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  expect(await w.pending(BOB)).toEqual([]);
});

test("S20.26, S08.34: past the week's last run, next waiver run is the changed run time's, after the deadline that brings it in", async () => {
  await w.onWaivers([SAKA]);
  await w.claim(BOB, SAKA);
  const clock = await (await actingAs(w.t, BOB)).query(api.waivers.waiverClock.clockOf, { leagueId: w.leagueId, hour: clockHourOf(Date.now()) });
  const deadline = clock.gameweeks.find(({ gameweek }) => gameweek === NEXT)!.deadline!;
  vi.setSystemTime(latestRunAt(FIRST_RULES.waivers.runs, deadline)! + 1);
  const newRun = deadline + HOUR_MS;
  await changeRules(w.t, w.leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs: [runTimeAt(newRun)] } }));

  expect(await nextWaiverRun()).toBe(newRun);
  const [running] = await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries);
  expect(running.args[0]).toMatchObject({ leagueId: w.leagueId, at: newRun });
});

test("S20.26: the picker lists the league by name, as the admin's list of leagues holds every league", async () => {
  const { leagues } = await (await asAdmin(w.t)).query(api.admin.testMode.leagues, {});
  expect(leagues).toContainEqual(expect.objectContaining({ leagueId: w.leagueId }));
});

test("S20.24: without the test-only setting next waiver run is refused and no run starts", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  await expect(nextWaiverRun()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect(await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries)).toEqual([]);
});
