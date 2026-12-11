// The gameweeks seam's live wiring, with Convex's query and mutation faked by name: what it reads, and
// what ticking resolves with when the server does it, refuses it, or can't be reached.

import { renderHook } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { expect, test, vi } from "vitest";
import { silenceConsoleError } from "../../support/console.setup";
import { season } from "../../support/src/gameweeks.harness";
import { liveGameweeks } from "../../../src/gameweeks/liveGameweeks";
import { setFailedWords } from "../../../src/gameweeks/words";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";
import { GAMEWEEK_12_CLOCK, WEDNESDAY_NOON } from "../../support/src/waiverClock.harness";
import { MINUTE_MS } from "../../../convex/shared/time";

const convex = vi.hoisted(() => ({ ofLeague: vi.fn(), scoringStart: vi.fn(), setUsed: vi.fn(), clock: vi.fn(), pending: vi.fn(), runNow: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "gameweeks/leagueGameweeks:ofLeague": convex.ofLeague,
      "gameweeks/scoringStart:ofLeague": convex.scoringStart,
      "waivers/waiverClock:clockOf": convex.clock,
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
  convex.scoringStart.mockReturnValue({ start: 11, ticked: [], seasonBegun: false });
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
  convex.setUsed.mockRejectedValue(new ConvexError(REFUSAL));
  expect(await view().setUsed(3, false)).toBe(REFUSAL);
});

test("any other failure is logged and said plainly", async () => {
  const failure = new Error("offline");
  convex.setUsed.mockRejectedValue(failure);
  const logged = silenceConsoleError();

  expect(await view().setUsed(17, true)).toBe(setFailedWords);
  expect(logged).toHaveBeenCalledWith("Ticking gameweek 17 failed:", failure);
});

test("S08.31 the Waivers panel's claims due count those a run now would decide, at the minute, with the lock read from the hour's clock", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.clock.mockReturnValue(GAMEWEEK_12_CLOCK);
  convex.pending.mockReturnValue([{ claimableFrom: WEDNESDAY_NOON }, { claimableFrom: null }, { claimableFrom: WEDNESDAY_NOON + MINUTE_MS }]);
  expect(view().waivers).toEqual({ underWay: null, claimsDue: 2 });
  expect(convex.clock).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });

  // Gameweek 12 begun and under way: the lock.
  const [{ deadline }] = GAMEWEEK_12_CLOCK.gameweeks;
  vi.setSystemTime(deadline! + MINUTE_MS);
  convex.clock.mockReturnValue({ ...GAMEWEEK_12_CLOCK, underWay: [12] });
  expect(view().waivers?.underWay).toBe(12);
  vi.useRealTimers();
});

test("S08.31 running waivers now calls waivers/waiverRunNow:runNow, and a refusal comes back as the server's words", async () => {
  convex.runNow.mockResolvedValue(null);
  expect(await view().runWaiversNow()).toBeNull();
  expect(convex.runNow).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });

  convex.runNow.mockRejectedValue(new ConvexError(REFUSAL));
  expect(await view().runWaiversNow()).toBe(REFUSAL);
});
