// A match Sportmonks never finishes sending (spec/07 `S07.16`): a man who played and is still missing
// at full time has his stats worked out from the match, and they count; the match locks 3 hours after
// full time, on the dubious goals lock's setting (`S24.22`), unless Sportmonks' own figures come first,
// when they replace the worked-out ones and it locks as `S07.2` says.

import { beforeEach, expect, test, vi } from "vitest";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { statsIfWhole } from "../../../convex/stats/matchRecords";
import { FULL_TIME_READ, heldMatch, syncAt, withHullEverton, withNoStatsOf } from "../../support/convex/matchStats.harness";
import { GELHARDT } from "../../support/convex/teamPoints.harness";
import { clockRunsTo, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { recordedGw6 } from "../../support/recorded/gw6.payloads";

beforeEach(() => vi.useFakeTimers());

// Gelhardt started for Hull and scored at 48', off at 64'.
const GOALS_CLOSE = FULL_TIME_READ + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS;
const unsent = () => withNoStatsOf(recordedGw6(), GELHARDT);
const gelhardt = async (t: TestConvex) => (await heldMatch(t)).records.get(GELHARDT)!;
const state = async (t: TestConvex) => (await heldMatch(t)).status?.state;

test("S07.16: a man Sportmonks sent nothing for gets his minutes and goal at full time, and they count", async () => {
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, unsent());

  expect(statsIfWhole(await gelhardt(t))).toMatchObject({ minutes: 64, goals_scored: 1, goals_conceded: 1 });
  // The record still says his own never came, for the feeds page and the Matches tab.
  expect(await gelhardt(t)).toMatchObject({ arrived: false, workedOut: expect.arrayContaining(["minutes"]) });
  expect((await heldMatch(t)).status).toMatchObject({ state: "provisional", workedOut: true });
});

test("S07.16: his stats never coming, the match locks 3 hours after full time with nobody pressing anything", async () => {
  silenceConsoleError(); // its lock asks for the gameweek's recap, and Claude isn't set up here
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, unsent());

  await clockRunsTo(t, GOALS_CLOSE - MINUTE_MS);
  expect(await state(t)).toBe("provisional");
  await clockRunsTo(t, GOALS_CLOSE);
  expect(await state(t)).toBe("locked");
  expect(await gelhardt(t)).toMatchObject({ state: "locked", stats: expect.objectContaining({ minutes: 64 }) });
});

test.each([
  ["inside the correction window", 30 * MINUTE_MS, HOUR_MS],
  ["after it", 150 * MINUTE_MS, 210 * MINUTE_MS],
])("S07.16, S07.2: his own figures coming %s replace the worked-out ones, and the match locks as S07.2 says", async (_, sentAfter, locksAfter) => {
  silenceConsoleError();
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, unsent());
  await syncAt(t, FULL_TIME_READ + sentAfter, recordedGw6());

  expect(await gelhardt(t)).toMatchObject({ arrived: true, stats: expect.objectContaining({ minutes: 64, goals_scored: 1 }) });
  expect((await gelhardt(t)).workedOut).toBeUndefined();
  expect((await heldMatch(t)).status).toMatchObject({ state: "complete", completeAt: FULL_TIME_READ + sentAfter });
  expect((await heldMatch(t)).status).not.toHaveProperty("workedOut");
  await clockRunsTo(t, FULL_TIME_READ + locksAfter - MINUTE_MS);
  expect(await state(t)).toBe("complete");
  await clockRunsTo(t, FULL_TIME_READ + locksAfter);
  expect(await state(t)).toBe("locked");
});

test("S07.16, S07.2: his own figures arriving after the lock fill his record, the match locked as it was", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  await syncAt(t, FULL_TIME_READ, unsent());
  await clockRunsTo(t, GOALS_CLOSE);
  const { lockedAt } = (await heldMatch(t)).status!;

  await syncAt(t, GOALS_CLOSE + HOUR_MS, recordedGw6());

  expect(await gelhardt(t)).toMatchObject({ arrived: true, state: "locked" });
  expect((await gelhardt(t)).workedOut).toBeUndefined();
  expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt });
});
