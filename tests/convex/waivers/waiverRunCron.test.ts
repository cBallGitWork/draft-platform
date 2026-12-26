import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PING_URL_ENV } from "../../../convex/heartbeats/heartbeat";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { DATE_DAYS, latestRunAt, WAIVER_CHECK_EVERY } from "../../../convex/waivers/waiverTimes";
import { changeRules, HELD_FIRST_RULES, rulesWith } from "../../support/convex/leagueRules.harness";
import { adminCreatesLeague, TEST_LEAGUE_TEAMS, BOB } from "../../support/convex/leagues.harness";
import { NEXT, PALMER, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";
import { everyJobRuns, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";

// The waiver cron (#1198, spec/08): it runs each league's waivers at its run times, once, and only
// at a time that was a run time when it came (#1468).

let w: WaiverLeague;
/** The league's next run time, within the week, with the gameweeks around it over, so it falls
 *  outside the lock. */
let runTime: number;
beforeEach(async () => {
  w = await waiverLeague();
  runTime = latestRunAt(FIRST_RULES.waivers.runs, Date.now() + WEEK_MS)!;
  for (const gameweek of [NEXT, NEXT + 1]) await w.matchIs(gameweek, "fullTime");
});

const ranAt = () => w.t.run(async (ctx) => (await ctx.db.query("waiverOrders").unique())?.ranAt);
const runDue = async () => {
  await w.t.mutation(internal.waivers.waiverRun.runDue, {});
  await everyJobRuns(w.t);
};

describe("the cron", () => {
  test("runs each league's waivers at its run time, once", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    vi.setSystemTime(runTime + 2 * MINUTE_MS);

    await runDue();
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
    expect(await ranAt()).toBe(runTime);

    await w.onWaivers([PALMER], runTime);
    await runDue();
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
  });

  test("S03.11 S08.34 a run time the commissioner adds mid-gameweek never runs before the next deadline, gone or still ahead", async () => {
    vi.setSystemTime(runTime + 2 * MINUTE_MS);
    await runDue();
    expect(await ranAt()).toBe(runTime);

    // At 20:00 on the run's day the commissioner adds 19:00 that day, already gone, and 21:00.
    await w.onWaivers([PALMER], runTime);
    await w.claim(BOB, PALMER);
    vi.setSystemTime(runTime + 2 * HOUR_MS);
    const day = DATE_DAYS[new Date(runTime).getUTCDay()];
    const runs = [...FIRST_RULES.waivers.runs, { day, hour: 19, minute: 0 }, { day, hour: 21, minute: 0 }];
    await changeRules(w.t, w.leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs } }));
    vi.setSystemTime(runTime + 2 * HOUR_MS + 2 * MINUTE_MS);
    await runDue();
    expect(await ranAt()).toBe(runTime);
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });

    // 21:00 was still ahead, but the change waits for the next gameweek (waiverTimes.test.ts has
    // it running from that deadline).
    vi.setSystemTime(runTime + 3 * HOUR_MS + 2 * MINUTE_MS);
    await runDue();
    expect(await ranAt()).toBe(runTime);
    expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
  });

  test("starts nothing where the site's timed jobs are off", async () => {
    vi.stubEnv(TIMED_JOBS_SETTING, "");
    vi.setSystemTime(runTime + 2 * MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.runDue, {});
    expect(await pendingJobs(w.t, internal.waivers.waiverRun.runLeagueDue)).toEqual([]);
  });

  test("a league whose run it starts is looked at again on the next pass, in case it fails", async () => {
    vi.setSystemTime(runTime + 2 * MINUTE_MS);
    await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, { leagueId: w.leagueId });
    expect(await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries)).toHaveLength(1);
    const checks = await w.t.run((ctx) => ctx.db.query("leagueChecks").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique());
    expect(checks?.waiversAt).toBe(Date.now() + WAIVER_CHECK_EVERY.minutes * MINUTE_MS);
  });

  test("each league is checked in its own transaction, so one league's fault stops no other's run (#1762)", async () => {
    vi.stubEnv(PING_URL_ENV, "https://hc-ping.com/ping-key");
    const logged = silenceConsoleError();
    // Another league, due at the same run time, that has lost its rules, so its check throws.
    const other = await adminCreatesLeague(w.t, TEST_LEAGUE_TEAMS, "Another league");
    await w.t.run(async (ctx) => {
      const rules = ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", other));
      for (const row of await rules.collect()) await ctx.db.delete("leagueRules", row._id);
    });
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    vi.setSystemTime(runTime + 2 * MINUTE_MS);

    await w.t.mutation(internal.waivers.waiverRun.runDue, {});
    expect((await pendingJobs(w.t, internal.heartbeats.heartbeat.beat)).map((job) => job.args)).toEqual([[{ check: "waiverRuns" }]]);
    const asked = (await pendingJobs(w.t, internal.waivers.waiverRun.runLeagueDue)).map((job) => job.args[0] as { leagueId: Id<"leagues"> });
    expect(asked.map(({ leagueId }) => leagueId).sort()).toEqual([w.leagueId, other].sort());

    for (const args of asked) await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, args);
    expect(logged).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(new RegExp(`^League ${other}'s waivers couldn't be checked .* has no rules`)));
    const [running] = await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries);
    await w.t.action(internal.waivers.waiverRunRetries.runWithRetries, running.args[0] as { leagueId: Id<"leagues">; at: number; backFrom: number | null });
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
    expect(await ranAt()).toBe(runTime);
  });
});
