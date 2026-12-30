import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { latestRunAt } from "../../../convex/waivers/waiverTimes";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { ANN, BOB } from "../../support/convex/leagues.harness";
import { moveMatch } from "../../support/convex/matchMoves.harness";
import { pendingJobs } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, NEXT, PALMER, runTimeAt, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// A waiver run skipped only because the admin's wrong match move passed a deadline is made once the
// move is taken back, judged by its own time (#4643, gameweeks/moveTakeBack.ts; spec/08 S08.11).

/** Gameweek 4's one match, played, over a day ago. */
const PLAYED = NEXT - 1;

let w: WaiverLeague;
/** The league's one run time, two hours on, well before gameweek 5's deadline. */
let runTime: number;
beforeEach(async () => {
  w = await waiverLeague();
  const runs = [runTimeAt(Date.now() + 2 * HOUR_MS)];
  await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, waivers: { ...rules.waivers, runs } }));
  runTime = latestRunAt(runs, Date.now() + 3 * HOUR_MS)!;
  await w.onWaivers([SAKA, PALMER]);
  await w.claim(BOB, SAKA);
});

/** The cron's look at the league, and the run it starts, if any: only those, as every job would
 *  fire the deadline alarms the move set too. */
const runDue = async () => {
  const runs = () => pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries);
  const before = (await runs()).length;
  await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, { leagueId: w.leagueId });
  for (const job of (await runs()).slice(before)) {
    await w.t.action(internal.waivers.waiverRunRetries.runWithRetries, job.args[0] as { leagueId: Id<"leagues">; at: number; backFrom: number | null });
  }
};

/** Gameweek 4's match moved into 5 an hour before the run, so 5 reads as under way; the run time
 *  passed and skipped; then the move undone half an hour after it. */
async function wrongMoveOverTheRun() {
  vi.setSystemTime(runTime - HOUR_MS);
  await moveMatch(w.t, PLAYED, NEXT);
  vi.setSystemTime(runTime + 2 * MINUTE_MS);
  await runDue();
  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "onWaivers" });
  vi.setSystemTime(runTime + 30 * MINUTE_MS);
  await moveMatch(w.t, PLAYED, null);
}

test("S08.11 a run skipped only because a wrong match move locked the gameweek is made once the move is undone: the bid settles and the rest are free agents", async () => {
  await wrongMoveOverTheRun();

  await runDue();
  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  await w.pickUp(ANN, PALMER, ANNS_FIRST_DROP);
  expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
});

test("S08.11 a run skipped while gameweek 4 was truly under way stays skipped when a wrong move over it is undone", async () => {
  await w.matchIs(PLAYED, "live");
  await wrongMoveOverTheRun();
  // Its match was over only after the run's time.
  await w.t.run(async (ctx) => {
    const score = (await ctx.db.query("matchScores").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", PLAYED)).unique())!;
    await ctx.db.patch("matchScores", score._id, { state: "fullTime", fullTimeAt: runTime + 10 * MINUTE_MS });
  });

  await runDue();
  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "onWaivers" });
});
