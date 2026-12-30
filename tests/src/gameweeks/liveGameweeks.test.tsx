// The gameweeks seam's live wiring, with Convex's query and mutation faked by name: what it reads, and
// what ticking resolves with when the server does it, refuses it, or can't be reached.

import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { season } from "../../support/src/gameweeks.harness";
import { liveGameweeks } from "../../../src/gameweeks/liveGameweeks";
import { setFailedWords } from "../../../src/gameweeks/words";
import { A_LEAGUE_ID, failsPlainly, refusesInItsOwnWords } from "../../support/src/convexReact.harness";
import { GAMEWEEK_12_CLOCK, THURSDAYS_RUN, WEDNESDAY_NOON } from "../../support/src/waiverClock.harness";
import { MINUTE_MS } from "../../../convex/shared/time";
import type { HeldWaivers } from "../../../convex/waivers/waiverOrder";

const convex = vi.hoisted(() => ({ ofLeague: vi.fn(), scoringStart: vi.fn(), setUsed: vi.fn(), waivers: vi.fn(), pending: vi.fn(), runNow: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "gameweeks/leagueGameweeks:ofLeague": convex.ofLeague,
      "gameweeks/scoringStart:ofLeague": convex.scoringStart,
      "waivers/waiverOrder:ofLeague": convex.waivers,
      "waivers/waiverClaims:pending": convex.pending,
    },
    mutations: { "gameweeks/leagueGameweeks:setUsed": convex.setUsed, "waivers/waiverRunNow:runNow": convex.runNow },
  }),
);

const REFUSAL = "Gameweek 3 has begun, so it can't be ticked or unticked.";
const view = () => renderHook(() => liveGameweeks.useLeagueGameweeks(A_LEAGUE_ID)).result.current;

test("it reads the league's gameweeks from gameweeks/leagueGameweeks:ofLeague, as they come", () => {
  const gameweeks = season();
  convex.ofLeague.mockReturnValue(gameweeks);
  expect(view().gameweeks).toBe(gameweeks);
  expect(convex.ofLeague).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
});

test("it reads the scoring start from gameweeks/scoringStart:ofLeague, undefined while it loads", () => {
  convex.scoringStart.mockReturnValue({ start: 11, ticked: [], seasonBegun: false, stillToDraft: false });
  expect(view().scoringStart).toBe(11);
  expect(convex.scoringStart).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
  convex.scoringStart.mockReturnValue(undefined);
  expect(view().scoringStart).toBeUndefined();
});

test("a tick gameweeks/leagueGameweeks:setUsed makes resolves with no problem", async () => {
  convex.setUsed.mockResolvedValue(null);
  expect(await view().setUsed(17, false)).toBeNull();
  expect(convex.setUsed).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 17, used: false });
});

test("a tick the server refuses resolves with the server's own words", async () => {
  await refusesInItsOwnWords({ fake: convex.setUsed, change: () => view().setUsed(3, false), words: REFUSAL });
});

test("any other failure is logged and said plainly", async () => {
  await failsPlainly({ fake: convex.setUsed, change: () => view().setUsed(17, true), doing: "Ticking gameweek 17", words: setFailedWords });
});

/** The league's waivers as waiverOrder.ts's `ofLeague` sends them, drafted, no run made yet, on
 *  gameweek 12's clock, with an order for before and after its end. */
const GAMEWEEK_12_WAIVERS: HeldWaivers = {
  type: "rotating",
  orders: [
    { ended: null, tableAfter: null, teams: [] },
    { ended: 12, tableAfter: 12, teams: [] },
  ],
  drafted: true,
  windowOpenedAt: null,
  clock: GAMEWEEK_12_CLOCK,
  delayed: false,
};
const [{ deadline: GAMEWEEK_12_DEADLINE }] = GAMEWEEK_12_CLOCK.gameweeks;

test("S08.31 the Waivers panel's claims due count those a run now would decide, at the minute, with the next run and the lock read from the hour's waivers", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.waivers.mockReturnValue(GAMEWEEK_12_WAIVERS);
  convex.pending.mockReturnValue([{ claimableFrom: WEDNESDAY_NOON }, { claimableFrom: null }, { claimableFrom: WEDNESDAY_NOON + MINUTE_MS }]);
  // No gameweek begun yet: free agency open.
  expect(view().waivers).toEqual({ underWay: null, claimsDue: 2, freeAgency: "open", nextRun: THURSDAYS_RUN.at });
  expect(convex.waivers).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });

  // Gameweek 12 begun and under way: the lock.
  vi.setSystemTime(GAMEWEEK_12_DEADLINE! + MINUTE_MS);
  convex.waivers.mockReturnValue({ ...GAMEWEEK_12_WAIVERS, clock: { ...GAMEWEEK_12_CLOCK, underWay: [12] } });
  expect(view().waivers).toMatchObject({ underWay: 12, freeAgency: "locked" });
  vi.useRealTimers();
});

test("S08.31 free agency is closed after a gameweek's last match until a run, and before the draft is over; no run ahead is null", () => {
  vi.useFakeTimers({ now: GAMEWEEK_12_DEADLINE! + MINUTE_MS });
  convex.pending.mockReturnValue([]);
  convex.waivers.mockReturnValue(GAMEWEEK_12_WAIVERS);
  expect(view().waivers?.freeAgency).toBe("closed");

  // The first run after the gameweek opens it.
  convex.waivers.mockReturnValue({ ...GAMEWEEK_12_WAIVERS, windowOpenedAt: GAMEWEEK_12_DEADLINE! + 2 * MINUTE_MS });
  vi.setSystemTime(GAMEWEEK_12_DEADLINE! + 3 * MINUTE_MS);
  expect(view().waivers?.freeAgency).toBe("open");

  convex.waivers.mockReturnValue({ ...GAMEWEEK_12_WAIVERS, drafted: false, clock: { ...GAMEWEEK_12_CLOCK, runs: [] } });
  expect(view().waivers).toMatchObject({ freeAgency: "closed", nextRun: null });
  vi.useRealTimers();
});

test("S08.31 running waivers now calls waivers/waiverRunNow:runNow, and a refusal comes back as the server's words", async () => {
  convex.runNow.mockResolvedValue(null);
  expect(await view().runWaiversNow()).toBeNull();
  expect(convex.runNow).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });

  await refusesInItsOwnWords({ fake: convex.runNow, change: () => view().runWaiversNow(), words: REFUSAL });
});

test("S08.31 woken past a deadline with the new hour still loading, the Waivers panel the earlier hour's waivers showed stays up", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.pending.mockReturnValue([]);
  // Wednesday noon's hour can't see gameweek 12 begun, so it sends no order for it ended.
  convex.waivers.mockReturnValue({ ...GAMEWEEK_12_WAIVERS, orders: [{ ended: null, teams: [] }] });
  const { result } = renderHook(() => liveGameweeks.useLeagueGameweeks(A_LEAGUE_ID));
  const before = result.current.waivers;
  expect(before).toMatchObject({ freeAgency: "open" });

  // The phone wakes a minute past the deadline: the minute moves on, the new hour not yet loaded.
  convex.waivers.mockReturnValue(undefined);
  act(() => vi.advanceTimersByTime(GAMEWEEK_12_DEADLINE! + MINUTE_MS - WEDNESDAY_NOON));
  expect(result.current.waivers).toBe(before);
  vi.useRealTimers();
});
