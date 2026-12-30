// The league home seam's live wiring, with Convex's query faked by name: what it asks the server,
// and that it hands on what comes back as it comes.

import { renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { FlaggedStarter } from "../../../convex/home/yourGameweek";
import { liveHome } from "../../../src/home/liveHome";
import { gameweekOneRecap, quietHome, quietJobs, quietNews } from "../../support/src/home.harness";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";
import { HOUR_MS } from "../../../convex/shared/time";

const convex = vi.hoisted(() => ({ clockOf: vi.fn(), ofLeague: vi.fn(), flaggedStarters: vi.fn(), matchdayOf: vi.fn(), ofGameweek: vi.fn(), news: vi.fn(), jobs: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "home/homeClock:clockOf": convex.clockOf,
      "home/leagueHome:ofLeague": convex.ofLeague,
      "home/leagueHome:flaggedStarters": convex.flaggedStarters,
      "home/leagueHome:matchdayOf": convex.matchdayOf,
      "home/recaps:ofGameweek": convex.ofGameweek,
      "home/leagueNews:ofLeague": convex.news,
      "home/runLeague:jobs": convex.jobs,
    },
  }),
);

test("its recap asks home/recaps:ofGameweek with the league and the gameweek, and hands on what comes back", () => {
  convex.ofGameweek.mockReturnValue(gameweekOneRecap);
  expect(renderHook(() => liveHome.useRecap(A_LEAGUE_ID, 1)).result.current).toBe(gameweekOneRecap);
  expect(convex.ofGameweek).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1 });
});

const now = 1_000_000;
const { matchday: _matchday, recap: _recap, nextDeadline: _nextDeadline, ...quietRead } = quietHome;
const heldHome = { ...quietRead, recap: null, nextDeadlines: [] };

/** What home/homeClock:clockOf sends for `gameweek`, begun, with `open`'s matches kicking off now. */
const timesAt = (gameweek: number, open: number[] = []) => ({
  gameweeks: [{ gameweek, deadline: 0 }],
  margins: { beforeMs: 0, afterMs: 0 },
  matches: open.map((fixtureCode) => ({ gameweek, fixtureCode, kickoff: now, fullTimeAt: null })),
});

// No read takes the minute (#1550, #2005): the clock query takes the hour and sends its times,
// judged at the minute, and the rest take what that says, so a new minute asks nothing new.
test("home/homeClock:clockOf takes only the hour; home/leagueHome:ofLeague takes the gameweek its times say, and the home comes back as read", () => {
  convex.clockOf.mockReturnValue(timesAt(1));
  convex.ofLeague.mockReturnValue(heldHome);
  const { result, rerender } = renderHook(({ minute }) => liveHome.useLeagueHome(A_LEAGUE_ID, minute), { initialProps: { minute: now } });
  expect(result.current).toEqual(quietHome);
  expect(convex.clockOf).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, hour: 0 });
  expect(convex.ofLeague).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1 });
  expect(convex.matchdayOf).toHaveBeenCalledWith("skip");

  rerender({ minute: now + 60_000 });
  expect(convex.clockOf).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: 0 });
  expect(convex.ofLeague).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1 });
  rerender({ minute: HOUR_MS });
  expect(convex.clockOf).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, hour: HOUR_MS });
});

test("while a matchday is open it asks home/leagueHome:matchdayOf for its matches, and says the Vidiprinter delayed from the moment it sends", () => {
  convex.clockOf.mockReturnValue(timesAt(1, [9, 7]));
  convex.ofLeague.mockReturnValue(heldHome);
  convex.matchdayOf.mockReturnValue({ kind: "read", lines: [], delayedFrom: now + 1 });
  const { result, rerender } = renderHook(({ minute }) => liveHome.useLeagueHome(A_LEAGUE_ID, minute), { initialProps: { minute: now } });
  expect(convex.matchdayOf).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1, fixtureCodes: [7, 9] });
  expect(result.current?.matchday).toEqual({ gameweek: 1, commentary: { kind: "read", lines: [], delayed: false } });
  rerender({ minute: now + 1 });
  expect(result.current?.matchday).toEqual({ gameweek: 1, commentary: { kind: "read", lines: [], delayed: true } });
});

test("the recap leaves at the moment ofLeague sends with it", () => {
  convex.clockOf.mockReturnValue(timesAt(1));
  convex.ofLeague.mockReturnValue({ ...heldHome, recap: { ...gameweekOneRecap, until: now + 1 } });
  const { result, rerender } = renderHook(({ minute }) => liveHome.useLeagueHome(A_LEAGUE_ID, minute), { initialProps: { minute: now } });
  expect(result.current?.recap).toEqual(gameweekOneRecap);
  rerender({ minute: now + 1 });
  expect(result.current?.recap).toBeNull();
});

test("the home keeps its place while a new gameweek's read or the matchday's new matches load", () => {
  convex.clockOf.mockReturnValue(timesAt(1, [7]));
  convex.ofLeague.mockReturnValue(heldHome);
  convex.matchdayOf.mockReturnValue({ kind: "read", lines: [], delayedFrom: Infinity });
  const { result, rerender } = renderHook(({ minute }) => liveHome.useLeagueHome(A_LEAGUE_ID, minute), { initialProps: { minute: now } });
  const before = result.current;
  expect(before?.matchday).toEqual({ gameweek: 1, commentary: { kind: "read", lines: [], delayed: false } });

  convex.clockOf.mockReturnValue(timesAt(1, [9, 7]));
  convex.matchdayOf.mockReturnValue(undefined);
  rerender({ minute: now + 60_000 });
  expect(result.current).toEqual(before);

  convex.clockOf.mockReturnValue(timesAt(2));
  convex.ofLeague.mockReturnValue(undefined);
  rerender({ minute: now + 120_000 });
  expect(result.current).toEqual({ ...before, matchday: null });
});

describe("Mail's flagged starters (S16.7)", () => {
  const saka: FlaggedStarter = { playerCode: 1, name: "Saka", availability: "doubtful", kickoff: now + 1 };
  const flaggedFrom = () => renderHook(({ minute }) => liveHome.useFlaggedStarters(A_LEAGUE_ID, minute), { initialProps: { minute: now } });

  /** The clock's times with gameweek 1 locked and gameweek 2 locking at `deadline`. */
  const twoGameweeks = (deadline: number) => ({ ...timesAt(1), gameweeks: [{ gameweek: 1, deadline: 0 }, { gameweek: 2, deadline }] });

  test("asks home/leagueHome:flaggedStarters alone, with the next gameweek still to lock, and drops each at his kickoff with nothing new asked", () => {
    convex.clockOf.mockReturnValue(twoGameweeks(now + 10));
    convex.flaggedStarters.mockReturnValue([saka]);
    convex.ofLeague.mockClear();
    const { result, rerender } = flaggedFrom();
    expect(result.current).toEqual([saka]);
    rerender({ minute: now + 1 });
    expect(result.current).toEqual([]);
    expect(convex.flaggedStarters).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 2 });
    expect(convex.ofLeague).not.toHaveBeenCalled();
  });

  test("S16.8: lists no one once every gameweek has locked, as a locked lineup waits on no one (#4347)", () => {
    convex.clockOf.mockReturnValue(twoGameweeks(now - 1));
    convex.flaggedStarters.mockReturnValue([saka]);
    const { result } = flaggedFrom();
    expect(convex.flaggedStarters).toHaveBeenLastCalledWith("skip");
    expect(result.current).toEqual([]);
  });

  test("keeps the last list while a new gameweek's loads, and lists no one with no gameweek", () => {
    convex.clockOf.mockReturnValue(twoGameweeks(now + 10));
    convex.flaggedStarters.mockReturnValue([saka]);
    const { result, rerender } = flaggedFrom();

    convex.clockOf.mockReturnValue({ ...timesAt(1), gameweeks: [{ gameweek: 1, deadline: 0 }, { gameweek: 3, deadline: now + 10 }] });
    convex.flaggedStarters.mockReturnValue(undefined);
    rerender({ minute: now });
    expect(result.current).toEqual([saka]);

    convex.clockOf.mockReturnValue({ ...timesAt(1), gameweeks: [] });
    rerender({ minute: now });
    expect(convex.flaggedStarters).toHaveBeenLastCalledWith("skip");
    expect(result.current).toEqual([]);
  });
});

test("its News asks home/leagueNews:ofLeague with the league, the page and the filters, and hands on what comes back", () => {
  const asked = { before: { at: 2, filed: 1 }, teamId: null, kind: "playerDropped" as const };
  convex.news.mockReturnValue(quietNews);
  expect(renderHook(() => liveHome.useLeagueNews(A_LEAGUE_ID, asked)).result.current).toBe(quietNews);
  expect(convex.news).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, ...asked });
});

test("what the league needs asks home/runLeague:jobs once the clock says the gameweek, null with none", () => {
  convex.jobs.mockReturnValue(quietJobs);
  convex.clockOf.mockReturnValue(undefined);
  const { result, rerender } = renderHook(() => [liveHome.useRunLeagueJobs(A_LEAGUE_ID, now), liveHome.useGameweek(A_LEAGUE_ID, now)]);
  expect(convex.jobs).toHaveBeenLastCalledWith("skip");
  expect(result.current[1]).toBeUndefined();

  convex.clockOf.mockReturnValue(timesAt(1));
  rerender();
  expect(convex.jobs).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1 });
  expect(result.current).toEqual([quietJobs, 1]);

  convex.clockOf.mockReturnValue({ ...timesAt(1), gameweeks: [] });
  rerender();
  expect(convex.jobs).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: null });
});

test("it is undefined while loading", () => {
  convex.clockOf.mockReturnValue(undefined);
  convex.ofLeague.mockReturnValue(undefined);
  expect(renderHook(() => liveHome.useLeagueHome(A_LEAGUE_ID, now)).result.current).toBeUndefined();
  expect(convex.ofLeague).toHaveBeenCalledWith("skip");
});
