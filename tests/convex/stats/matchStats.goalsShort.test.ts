// A match whose goals never add up to its score (#4446; spec/07 `S07.10`, `S07.16`): Hull v Everton
// ends 2-2 but Sportmonks never sends its last goal, every man's own stats sent. It is stored at full
// time and locks 3 hours after, on the dubious goals lock's setting (`S24.22`), its gameweek final, unless a
// read with every goal comes first; the run still fails on it, so the admin is emailed (S15.1). So
// does one with a goal left without its result, sent twice or one too many (#4580), and one with no
// line-ups, whose run fails on it too.

import { beforeEach, expect, test, vi } from "vitest";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { noLineUps } from "../../../convex/football/feed/sportmonksLateStats";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { isGameweekFinal } from "../../../convex/stats/gameweekFinals";
import { FULL_TIME_READ, GAMEWEEK, HULL_EVERTON, heldMatch, syncAt, withHullEverton } from "../../support/convex/matchStats.harness";
import { clockRunsTo, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { recordedGw6, type Gw6Payloads } from "../../support/recorded/gw6.payloads";

beforeEach(() => vi.useFakeTimers());

const GOALS_CLOSE = FULL_TIME_READ + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS;
const state = async (t: TestConvex) => (await heldMatch(t)).status?.state;
const gameweekFinal = (t: TestConvex) => t.run((ctx) => isGameweekFinal(ctx, GAMEWEEK, "the test's gameweek"));

/** `payloads` with the 2-2 equaliser never sent. */
function lastGoalUnsent(payloads: Gw6Payloads = recordedGw6()): Gw6Payloads {
  payloads.match.events = payloads.match.events!.filter((event) => event.result !== "2-2");
  return payloads;
}

test("S07.10, S07.16: a match a goal short is stored at full time and locks 3 hours after, its gameweek final", async () => {
  silenceConsoleError(); // the run's failure, and its lock asking for the gameweek's recap
  const t = await withHullEverton();
  const run = await syncAt(t, FULL_TIME_READ, lastGoalUnsent());

  expect(run.outcome).toMatchObject({ ok: true, matches: [{ ok: false, error: expect.stringContaining("Sportmonks sent 3 goals for match") }] });
  expect((await heldMatch(t)).status).toMatchObject({ state: "provisional", workedOut: true });
  expect((await heldMatch(t)).records.size).toBeGreaterThan(0);
  await clockRunsTo(t, GOALS_CLOSE - MINUTE_MS);
  expect(await state(t)).toBe("provisional");
  expect(await gameweekFinal(t)).toBe(false);
  await clockRunsTo(t, GOALS_CLOSE + MINUTE_MS);
  expect(await state(t)).toBe("locked");
  expect(await gameweekFinal(t)).toBe(true);
});

/** `payloads` with the goal that made it `result` changed by `change`. */
function goalChanged(result: string, change: (goal: NonNullable<Gw6Payloads["match"]["events"]>[number], events: NonNullable<Gw6Payloads["match"]["events"]>) => void): Gw6Payloads {
  const payloads = recordedGw6();
  const events = payloads.match.events!;
  change(events.find((event) => event.result === result)!, events);
  return payloads;
}

test.each([
  ["a goal sent with no result", () => goalChanged("2-2", (goal) => (goal.result = null))],
  ["two goals with the same result", () => goalChanged("1-0", (goal, events) => events.push({ ...goal, id: goal.id + 1, minute: 3 }))],
  ["one goal too many", () => goalChanged("2-2", (goal, events) => events.push({ ...goal, id: goal.id + 1, result: "3-2", minute: 93 }))],
])("S07.10, S07.16: a match with %s at full time is stored and locks 3 hours after, its gameweek final", async (_, payloads) => {
  silenceConsoleError();
  const t = await withHullEverton();
  const run = await syncAt(t, FULL_TIME_READ, payloads());

  expect(run.outcome).toMatchObject({ ok: true, matches: [{ ok: false, error: expect.stringContaining("goals for match") }] });
  expect((await heldMatch(t)).status).toMatchObject({ state: "provisional", workedOut: true });
  expect((await heldMatch(t)).records.size).toBeGreaterThan(0);
  await clockRunsTo(t, GOALS_CLOSE - MINUTE_MS);
  expect(await state(t)).toBe("provisional");
  expect(await gameweekFinal(t)).toBe(false);
  await clockRunsTo(t, GOALS_CLOSE + MINUTE_MS);
  expect(await state(t)).toBe("locked");
  expect(await gameweekFinal(t)).toBe(true);
});

test("S07.16, S07.2: a read with every goal before then is used instead, and the match locks as S07.2 says", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, lastGoalUnsent());
  const run = await syncAt(t, FULL_TIME_READ + 30 * MINUTE_MS, recordedGw6());

  expect(run.outcome).toMatchObject({ ok: true, matches: [{ ok: true }] });
  expect((await heldMatch(t)).status).toMatchObject({ state: "complete" });
  expect((await heldMatch(t)).status).not.toHaveProperty("workedOut");
  await clockRunsTo(t, FULL_TIME_READ + HOUR_MS);
  expect(await state(t)).toBe("locked");
});

test("S07.16, S15.2: a match with no line-ups at full time fails the run, naming it, and locks 3 hours after too", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  const payloads = recordedGw6();
  payloads.match.lineups = [];
  const run = await syncAt(t, FULL_TIME_READ, payloads);

  expect(run.outcome).toMatchObject({ ok: true, matches: [{ ok: false, error: expect.stringContaining(noLineUps(HULL_EVERTON)) }] });
  expect((await heldMatch(t)).status).toMatchObject({ state: "provisional", workedOut: true });
  await clockRunsTo(t, GOALS_CLOSE - MINUTE_MS);
  expect(await state(t)).toBe("provisional");
  await clockRunsTo(t, GOALS_CLOSE);
  expect(await state(t)).toBe("locked");
  expect(await gameweekFinal(t)).toBe(true);
});
