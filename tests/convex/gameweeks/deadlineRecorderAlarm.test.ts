import { describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { gameweekRefusals } from "../../../convex/gameweeks/leagueGameweeks";
import { kickoffOf } from "../../../convex/football/sportmonks/sportmonks";
import { HOUR_MS, SECOND_MS } from "../../../convex/shared/time";
import { syncWith } from "../../support/convex/seasonSync.harness";
import { clockRunsTo, expectRefused, pendingJobs } from "../../support/convex/test.harness";
import { matchesOf, recordedKickoffs, seasonRounds } from "../../support/recorded/season.payloads";
import {
  deadlineBefore,
  GAMEWEEK,
  kickoffsOf,
  leagueId,
  OPENER,
  passedRows,
  payloads,
  recordPassed,
  setUsedIn,
  shownDeadline,
  t,
  useDeadlineRecorderDeployment,
} from "../../support/convex/deadlineRecorder.harness";

useDeadlineRecorderDeployment();

// Between two six-hourly reads, six hours apart, a deadline passes: each recording sets an alarm for
// the soonest deadline to come, so the gameweek is recorded as begun when it passes, not at the
// next sync.
describe("the alarm at the next deadline", () => {
  /** The alarms pending, each at its time. */
  const pendingAlarms = async () =>
    (await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines)).map((job) => job.scheduledTime);
  /** The first rules' soonest deadline still to come, from each gameweek's first kickoff. */
  const soonestToCome = () =>
    Math.min(
      ...seasonRounds(payloads)
        .map(({ name }) => deadlineBefore(kickoffsOf(Number(name))[0]))
        .filter((deadline) => deadline > Date.now()),
    );

  test("a deadline passing with no sync since is recorded as it passes", async () => {
    await clockRunsTo(t, deadlineBefore(OPENER));

    expect((await passedRows()).find((row) => row.leagueId === leagueId && row.gameweek === GAMEWEEK)?.deadline).toBe(deadlineBefore(OPENER));
    expect(await shownDeadline(GAMEWEEK)).toBe(deadlineBefore(OPENER));
    await expectRefused(setUsedIn(GAMEWEEK, false), gameweekRefusals.begun(GAMEWEEK));
  });

  test("two syncs leave one alarm pending, at the soonest deadline to come", async () => {
    await syncWith(t, payloads);

    expect(await pendingAlarms()).toEqual([soonestToCome()]);
  });

  test("the pending alarm is kept by its id, and a recording with the same soonest deadline keeps it as it is", async () => {
    const [alarm] = await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines);
    const rows = () => t.run((ctx) => ctx.db.query("deadlineAlarms").collect());
    expect((await rows()).map(({ scheduledId, at }) => ({ scheduledId, at }))).toEqual([{ scheduledId: alarm._id, at: soonestToCome() }]);

    await recordPassed();

    expect((await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines)).map((job) => job._id)).toEqual([alarm._id]);
    expect((await rows()).map((row) => row.scheduledId)).toEqual([alarm._id]);
  });

  // Moved earlier, an opener leaves for the gameweek before: its window keeps its first scheduled
  // start (#1416). Moved later, it stays, and the deadline follows the first kickoff as it stands.
  test("a gameweek's opener moved an hour later cancels the alarm set for the old deadline: one is left pending, at the new one", async () => {
    const stale = soonestToCome();
    expect(await pendingAlarms()).toEqual([stale]);
    const moved = recordedKickoffs();
    const round = seasonRounds(moved).find(({ fixtures }) => fixtures!.some((match) => deadlineBefore(kickoffOf(match)!) === stale))!;
    const opener = round.fixtures!.find((match) => deadlineBefore(kickoffOf(match)!) === stale)!;
    opener.starting_at_timestamp = (kickoffOf(opener)! + HOUR_MS) / SECOND_MS;
    const firstKickoff = Math.min(...round.fixtures!.map((match) => kickoffOf(match)!));
    expect(deadlineBefore(firstKickoff)).toBeGreaterThan(stale);

    await syncWith(t, moved);

    expect(await pendingAlarms()).toEqual([deadlineBefore(firstKickoff)]);
  });

  test("once no deadline is to come, no alarm is left pending", async () => {
    const lastKickoff = Math.max(...matchesOf(payloads).map((match) => kickoffOf(match)!));
    vi.setSystemTime(lastKickoff);
    await recordPassed();

    expect(await pendingAlarms()).toEqual([]);
  });
});
