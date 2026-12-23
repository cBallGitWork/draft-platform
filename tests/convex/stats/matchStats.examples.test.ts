// spec/07's S07.2 example table, run row by row (#454): its lock times through late stats. A row
// Craig changes fails here until the code agrees.

import { beforeEach, expect, test, vi } from "vitest";
import spec from "../../../spec/07-scoring.md?raw";
import { internal } from "../../../convex/_generated/api";
import { FULL_TIME_READ, heldMatch, syncAt, withHullEverton, withNoStatsOf } from "../../support/convex/matchStats.harness";
import { elapse } from "../../support/convex/test.harness";
import { FULL_STATS, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { exampleTable } from "../../support/specExamples";
import { MINUTE_MS } from "../../../convex/shared/time";

beforeEach(() => vi.useFakeTimers());

/** A table's "17:40" as minutes into the day. */
function minutesOf(clock: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (match === null) throw new Error(`"${clock}" is not a time like 17:00`);
  return Number(match[1]) * 60 + Number(match[2]);
}

/** The answer whose table this file runs. */
const LOCKS = "S07.2";

const locks = exampleTable(spec, LOCKS);
/** The window as the answer itself words it, "is 1 hour after full time", so the rows and the
 *  answer can't drift apart. */
const windowHours = Number(/is (\d+) hours? after full time/.exec(spec)?.[1] ?? NaN);

test(`${LOCKS} names the window its rows assume`, () => {
  expect(windowHours).toBeGreaterThan(0);
});

test.each(locks.map((row) => [row["full time"]!, row["last record arrives"]!, row["locks"]!]))(
  `${LOCKS}: full time at %s, the last record arriving at %s, locks at %s`,
  async (fullTime, arrives, locksAt) => {
    // Each time is read against the table's full time, which the harness's full-time read stands for.
    const at = (clock: string) => FULL_TIME_READ + (minutesOf(clock) - minutesOf(fullTime)) * MINUTE_MS;
    const t = await withHullEverton();
    await t.mutation(internal.admin.platformSettings.setSettings, { statCorrectionWindowMinutes: windowHours * 60 });

    if (at(arrives) > FULL_TIME_READ) {
      // Coyle is the record still to come.
      await syncAt(t, FULL_TIME_READ, withNoStatsOf(recordedGw6(), FULL_STATS.coyle.code));
      await elapse(t, at(arrives) - FULL_TIME_READ);
    }
    await syncAt(t, at(arrives), recordedGw6());
    // A due lock runs when the test lets time pass, and stamps that moment: so the row is checked
    // a minute before its lock and at it, never by how far the test happened to elapse.
    await elapse(t, at(locksAt) - at(arrives) - MINUTE_MS);
    expect((await heldMatch(t)).status?.state).not.toBe("locked");

    await elapse(t, MINUTE_MS);
    expect((await heldMatch(t)).status).toMatchObject({ state: "locked", lockedAt: at(locksAt) });
  },
);
