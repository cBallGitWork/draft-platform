// The claims seam's live wiring, with Convex's queries faked by name: the pending claims are read
// with no minute, and each claim's run is judged at the minute from the hour's waiver clock; the
// waiver order is asked for by the hour and judged at the minute too (#2008).

import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { MINUTE_MS, WEEK_MS } from "../../../../convex/shared/time";
import { liveClaims } from "../../../../src/myTeam/claims/liveClaims";
import { A_LEAGUE_ID } from "../../../support/src/convexReact.harness";
import { GAMEWEEK_12_CLOCK, THURSDAYS_RUN, WEDNESDAY_NOON } from "../../../support/src/waiverClock.harness";

const convex = vi.hoisted(() => ({ pending: vi.fn(), clock: vi.fn(), waivers: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../../support/src/convexReact.harness")).fakeConvexReact({
    queries: { "waivers/waiverClaims:pending": convex.pending, "waivers/waiverClock:clockOf": convex.clock, "waivers/waiverOrder:ofLeague": convex.waivers },
  }),
);

const CLAIM = { claimId: "claim", teamId: "team", teamName: "Team 1", yours: true, claim: { playerCode: 7 }, drop: null };

test("pending claims are read with no minute, each with the run that can first take its player judged at the minute, or once he is off waivers the next run, which fails it (S08.14)", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.pending.mockReturnValue([
    { ...CLAIM, claimableFrom: 0 },
    { ...CLAIM, claimId: "gone", claimableFrom: null },
  ]);
  convex.clock.mockReturnValue(GAMEWEEK_12_CLOCK);
  expect(renderHook(() => liveClaims.usePendingClaims(A_LEAGUE_ID)).result.current).toEqual([
    { ...CLAIM, run: THURSDAYS_RUN },
    { ...CLAIM, claimId: "gone", run: THURSDAYS_RUN },
  ]);
  expect(convex.pending).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
  expect(convex.clock).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });
  vi.useRealTimers();
});

test("the waiver order is asked for by the hour, never the minute, with its runs, lock and window judged at the minute (S08.18, S08.14)", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  const teams = [{ teamId: "team", name: "Team 1", yours: true, tablePlace: 1, points: 0 }];
  convex.waivers.mockReturnValue({ type: "reverseStandings", orders: [{ ended: null, tableAfter: null, teams }], drafted: true, windowOpenedAt: null, clock: GAMEWEEK_12_CLOCK, delayed: false });
  const { result, rerender } = renderHook(() => liveClaims.useWaivers(A_LEAGUE_ID));
  const [deadline] = GAMEWEEK_12_CLOCK.gameweeks;
  expect(result.current).toEqual({
    type: "reverseStandings",
    teams,
    drafted: true,
    runs: [THURSDAYS_RUN],
    locked: false,
    windowOpen: true,
    windowShuts: { gameweek: 12, at: deadline.deadline },
    resetsAfter: 12,
    tableAfter: null,
    delayed: false,
  });
  expect(convex.waivers).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });

  // A minute on, the same hour is asked for.
  vi.setSystemTime(WEDNESDAY_NOON + 59 * MINUTE_MS);
  rerender();
  expect(convex.waivers).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });
  vi.useRealTimers();
});

test("the pending claims stay loading until the waiver clock has loaded, so no claim shows without its run (S08.14)", () => {
  convex.pending.mockReturnValue([{ ...CLAIM, claimableFrom: 0 }]);
  convex.clock.mockReturnValue(undefined);
  expect(renderHook(() => liveClaims.usePendingClaims(A_LEAGUE_ID)).result.current).toBeUndefined();
});

test("S08.39 a run its time has passed stays the next one, for its bids and in the runs, until it is made; then both name the one after", () => {
  const passed = THURSDAYS_RUN.at + 3 * MINUTE_MS;
  vi.useFakeTimers({ now: passed });
  // Gameweek 12 was over before the run, so it isn't skipped.
  const last = { ...GAMEWEEK_12_CLOCK, ranAt: THURSDAYS_RUN.at - WEEK_MS };
  const made = { ...last, ranAt: THURSDAYS_RUN.at };
  const named = (clock: typeof last) => {
    convex.pending.mockReturnValue([{ ...CLAIM, claimableFrom: 0 }]);
    convex.clock.mockReturnValue(clock);
    const teams = [{ teamId: "team", name: "Team 1", yours: true, tablePlace: 1, points: 0 }];
    convex.waivers.mockReturnValue({ type: "reverseStandings", orders: [{ ended: 12, tableAfter: 12, teams }], drafted: true, windowOpenedAt: null, clock, delayed: false });
    const [claim] = renderHook(() => liveClaims.usePendingClaims(A_LEAGUE_ID)).result.current!;
    return { row: claim.run?.at, panel: renderHook(() => liveClaims.useWaivers(A_LEAGUE_ID)).result.current!.runs.map(({ at }) => at) };
  };
  expect(named(last)).toEqual({ row: THURSDAYS_RUN.at, panel: [THURSDAYS_RUN.at] });
  expect(named(made)).toEqual({ row: THURSDAYS_RUN.at + WEEK_MS, panel: [THURSDAYS_RUN.at + WEEK_MS] });
  vi.useRealTimers();
});

test("S08.18 woken past a deadline with the new hour still loading, the waiver order the earlier hour sent stays up, as Scouting, Transactions and Settings' Waivers tab show it; the minute's own hour lacking it still fails", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  const teams = [{ teamId: "team", name: "Team 1", yours: true, tablePlace: 1, points: 0 }];
  // Wednesday noon's hour can't see gameweek 12 begun, so it sends no order for it ended.
  const noonsHour = { type: "reverseStandings", orders: [{ ended: null, teams }], drafted: true, windowOpenedAt: null, clock: GAMEWEEK_12_CLOCK, delayed: false, scoringStart: null };
  convex.waivers.mockReturnValue(noonsHour);
  const { result, rerender } = renderHook(() => liveClaims.useWaivers(A_LEAGUE_ID));
  const before = result.current;
  expect(before?.teams).toBe(teams);

  // The phone wakes a minute past the deadline: the minute moves on, the new hour not yet loaded.
  const [{ deadline }] = GAMEWEEK_12_CLOCK.gameweeks;
  convex.waivers.mockReturnValue(undefined);
  act(() => vi.advanceTimersByTime(deadline! + MINUTE_MS - WEDNESDAY_NOON));
  expect(result.current).toBe(before);

  convex.waivers.mockReturnValue(noonsHour);
  expect(() => rerender()).toThrow(/holds none with gameweek 12/);
  vi.useRealTimers();
});
