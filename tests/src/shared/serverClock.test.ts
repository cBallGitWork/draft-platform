// The tab's reading of the server's time (S04.24, S05.50) when an answer is slow: a first ask held
// while the connection comes up, or one sent again after a reconnect (#4409).

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SECOND_MS } from "../../../convex/shared/time";
import { forgetServerTime, MAX_ASKS, onReconnect, serverNow, syncServerTime } from "../../../src/shared/serverClock";

const NOON = Date.parse("2026-12-29T12:00:00Z");
/** How far the server's clock is ahead of the tab's in these tests. */
const AHEAD = 5 * SECOND_MS;

beforeEach(() => vi.useFakeTimers({ now: NOON }));
afterEach(() => {
  forgetServerTime();
  vi.useRealTimers();
});

/** An ask that takes `waitMs` before the server reads its clock and `afterMs` after it. */
const askTaking = (waitMs: number, afterMs = 0) => async () => {
  vi.advanceTimersByTime(waitMs);
  const serverAt = Date.now() + AHEAD;
  vi.advanceTimersByTime(afterMs);
  return serverAt;
};

/** How far the tab's reading of the server's time is out. */
const error = () => serverNow() - (Date.now() + AHEAD);

it("S04.24: an ask held 30 seconds while the connection comes up, then a quick one, leaves the clock right to within a second", async () => {
  const ask = vi.fn().mockImplementationOnce(askTaking(30 * SECOND_MS)).mockImplementation(askTaking(0));

  await syncServerTime(ask);

  expect(ask).toHaveBeenCalledTimes(2);
  expect(Math.abs(error())).toBeLessThan(SECOND_MS);
});

it("S04.24: a quick first answer is taken without asking again", async () => {
  const ask = vi.fn(askTaking(100, 100));

  await syncServerTime(ask);

  expect(ask).toHaveBeenCalledOnce();
  expect(Math.abs(error())).toBeLessThan(SECOND_MS);
});

it("S04.24: answers all slow keep the quickest, after asking a set number of times", async () => {
  const ask = vi
    .fn()
    .mockImplementationOnce(askTaking(30 * SECOND_MS))
    .mockImplementationOnce(askTaking(4 * SECOND_MS))
    .mockImplementation(askTaking(20 * SECOND_MS));

  await syncServerTime(ask);

  expect(ask).toHaveBeenCalledTimes(MAX_ASKS);
  expect(error()).toBe(2 * SECOND_MS);
});

it("S04.24: a slow answer after a reconnect doesn't replace a quick one the tab already goes by", async () => {
  await syncServerTime(askTaking(0));
  const slow = vi.fn(askTaking(0, 30 * SECOND_MS));

  await syncServerTime(slow);

  expect(slow).toHaveBeenCalledTimes(MAX_ASKS);
  expect(Math.abs(error())).toBeLessThan(SECOND_MS);
});

it("S04.24: the tab asks again each time the connection comes back, never at its first connection", () => {
  let tell: (state: { connectionCount: number }) => void = () => {};
  const again = vi.fn();
  const stop = onReconnect(
    {
      connectionState: () => ({ connectionCount: 0 }),
      subscribeToConnectionState: (listener) => {
        tell = listener;
        return () => {};
      },
    },
    again,
  );

  tell({ connectionCount: 1 });
  tell({ connectionCount: 1 });
  expect(again).not.toHaveBeenCalled();
  tell({ connectionCount: 2 });
  tell({ connectionCount: 2 });
  tell({ connectionCount: 3 });
  expect(again).toHaveBeenCalledTimes(2);
  stop();
});
