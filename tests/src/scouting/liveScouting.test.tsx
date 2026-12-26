// The Scouting seam's live wiring, with Convex's query faked by name: what it asks the server, and
// that it hands on what comes back as it comes, the players list filtered and sorted here (#1552).

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import type { PlayersFilters, PlayersSort } from "../../../convex/scouting/playersList";
import { liveScouting } from "../../../src/scouting/liveScouting";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";
import { PALMER, RICE, SAKA } from "../../support/src/scoutingScreen.harness";
import { GAMEWEEK_12_CLOCK, THURSDAYS_RUN, WEDNESDAY_NOON } from "../../support/src/waiverClock.harness";

const convex = vi.hoisted(() => ({ list: vi.fn(), clock: vi.fn(), compare: vi.fn(), everyone: vi.fn(), areaOf: vi.fn(), clubs: vi.fn(), flagged: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "scouting/playersList:list": convex.list,
      "waivers/waiverClock:clockOf": convex.clock,
      "scouting/compare:players": convex.compare,
      "scouting/per90:everyone": convex.everyone,
      "scouting/per90:areaOf": convex.areaOf,
      "scouting/besideList:clubs": convex.clubs,
      "scouting/besideList:flagged": convex.flagged,
    },
  }),
);

const filters: PlayersFilters = { availability: "freeAgents", position: "CB", clubId: 3 };
const sort: PlayersSort = { by: "club", descending: true };

const stat = "goals_scored";

test("it asks scouting/playersList:list with the league, the club and the shown stat, and hands on what comes back", () => {
  const list = { clubs: [], players: [] };
  convex.list.mockReturnValue(list);
  expect(renderHook(() => liveScouting.usePlayersList(A_LEAGUE_ID, filters, sort, stat)).result.current).toEqual(list);
  expect(convex.list).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, clubId: 3, stat });
});

test("it is undefined while loading", () => {
  convex.list.mockReturnValue(undefined);
  expect(renderHook(() => liveScouting.usePlayersList(A_LEAGUE_ID, filters, sort, null)).result.current).toBeUndefined();
});

test("it keeps the players the filters keep, in the sort's order, and a new sort or filter asks the server the same", () => {
  convex.list.mockClear().mockReturnValue({ clubs: [], players: [SAKA, RICE, PALMER] });
  const ask = { leagueId: A_LEAGUE_ID, clubId: null, stat: null };
  const { result, rerender } = renderHook(({ filters, sort }: { filters: PlayersFilters; sort: PlayersSort }) => liveScouting.usePlayersList(A_LEAGUE_ID, filters, sort, null), {
    initialProps: { filters: { availability: "all", position: null, clubId: null }, sort: { by: "name", descending: false } },
  });
  expect(result.current!.players.map(({ name }) => name)).toEqual(["Palmer", "Rice", "Saka"]);
  rerender({ filters: { availability: "owned", position: null, clubId: null }, sort: { by: "club", descending: true } });
  expect(result.current!.players.map(({ name }) => name)).toEqual(["Palmer", "Saka"]);
  for (const [asked] of convex.list.mock.calls) expect(asked).toEqual(ask);
});

const onWaivers = { availability: "onWaivers", position: null, clubId: null } as const;

test("a player on waivers gets the run that can first take him, judged at the minute from waivers/waiverClock:clockOf asked for the hour, so the list isn't asked again (S08.14)", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.list.mockClear().mockReturnValue({ clubs: [], players: [SAKA, { ...RICE, onWaivers: { claimableFrom: 0 } }, PALMER] });
  convex.clock.mockClear().mockReturnValue(GAMEWEEK_12_CLOCK);
  const { result } = renderHook(() => liveScouting.usePlayersList(A_LEAGUE_ID, onWaivers, { by: "name", descending: false }, null));
  expect(result.current!.players).toEqual([{ ...RICE, onWaivers: { firstRun: THURSDAYS_RUN } }]);
  expect(convex.clock).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });
  vi.useRealTimers();
});

test("a minute passing asks the waiver clock for the same hour, and a waiver player keeps his run across the hour's turn while the next hour's answer loads (S08.14)", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.list.mockClear().mockReturnValue({ clubs: [], players: [{ ...RICE, onWaivers: { claimableFrom: 0 } }] });
  convex.clock.mockClear().mockImplementation(({ hour }: { hour: number }) => (hour === WEDNESDAY_NOON ? GAMEWEEK_12_CLOCK : undefined));
  const { result } = renderHook(() => liveScouting.usePlayersList(A_LEAGUE_ID, onWaivers, { by: "name", descending: false }, null));
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(new Set(convex.clock.mock.calls.map(([asked]) => asked.hour))).toEqual(new Set([WEDNESDAY_NOON]));
  act(() => vi.advanceTimersByTime(HOUR_MS));
  expect(convex.clock.mock.lastCall![0].hour).toBe(WEDNESDAY_NOON + HOUR_MS);
  expect(result.current!.players).toEqual([{ ...RICE, onWaivers: { firstRun: THURSDAYS_RUN } }]);
  vi.useRealTimers();
});

test("a compared player on waivers gets the run that can first take him, as the list has it", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.compare.mockReturnValue([{ playerId: 1, onWaivers: { claimableFrom: 0 } }, { playerId: 2, onWaivers: null }]);
  convex.clock.mockReturnValue(GAMEWEEK_12_CLOCK);
  const { result } = renderHook(() => liveScouting.useComparison(A_LEAGUE_ID, [1, 2], null, "season"));
  expect(result.current).toEqual([{ playerId: 1, onWaivers: { firstRun: THURSDAYS_RUN } }, { playerId: 2, onWaivers: null }]);
  vi.useRealTimers();
});

test("it asks scouting/compare:players for the two codes, and hands on what comes back", () => {
  const comparison = [{ playerId: 1, onWaivers: null }, { playerId: 2, onWaivers: null }];
  convex.compare.mockReturnValue(comparison);
  expect(renderHook(() => liveScouting.useComparison(A_LEAGUE_ID, [1, 2], stat, "last6")).result.current).toEqual(comparison);
  expect(convex.compare).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, codes: [1, 2], stat, period: "last6" });
});

test("with no codes it skips the query", () => {
  expect(renderHook(() => liveScouting.useComparison(A_LEAGUE_ID, null, null, "season")).result.current).toBeUndefined();
  expect(convex.compare).toHaveBeenCalledWith("skip");
});

describe("the selected player's per-90 figures", () => {
  // Two ranked midfielders, and one with too few minutes, whose area the server leaves out.
  const [FIRST, SECOND, BARELY_PLAYED, NEVER_PLAYED] = [1, 2, 3, 4];
  const everyone = [
    { playerId: FIRST, area: "midfield", totals: { minutes: 900, goals_scored: 5 } },
    { playerId: SECOND, area: "midfield", totals: { minutes: 900, goals_scored: 10 } },
    { playerId: BARELY_PLAYED, area: null, totals: { minutes: 90, goals_scored: 1 } },
  ];
  const per90Of = (playerId: number) =>
    renderHook(({ playerId }: { playerId: number }) => liveScouting.usePer90(A_LEAGUE_ID, playerId, null, "last4"), { initialProps: { playerId } });
  const GOALS = { stat: "goals_scored" };

  beforeEach(() => {
    convex.everyone.mockReset().mockReturnValue(everyone);
    convex.areaOf.mockReset().mockImplementation((args: "skip" | object) => (args === "skip" ? undefined : "defence"));
  });

  test("are worked out here from the same players whoever he is, asking nothing about one they place", () => {
    const { result, rerender } = per90Of(FIRST);
    expect(result.current).toMatchObject({ area: "midfield", ranked: true });
    expect(result.current!.figures[0]).toEqual({ ...GOALS, total: 5, perNinety: 0.5, percentile: 50 });
    rerender({ playerId: SECOND });
    expect(result.current!.figures[0]).toEqual({ ...GOALS, total: 10, perNinety: 1, percentile: 100 });
    for (const [asked] of convex.everyone.mock.calls) expect(asked).toEqual({ leagueId: A_LEAGUE_ID, stat: null, period: "last4" });
    for (const [asked] of convex.areaOf.mock.calls) expect(asked).toBe("skip");
  });

  test("of a player too few minutes to be ranked, or with none, ask for his area alone, and load until it comes", () => {
    const { result, rerender } = per90Of(BARELY_PLAYED);
    expect(convex.areaOf).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, playerId: BARELY_PLAYED });
    expect(result.current).toMatchObject({ area: "defence", ranked: false });
    rerender({ playerId: NEVER_PLAYED });
    expect(result.current).toMatchObject({ area: "defence", ranked: false });
    expect(result.current!.figures[0]).toMatchObject({ total: 0, perNinety: null, percentile: null });
    convex.areaOf.mockReturnValue(undefined);
    rerender({ playerId: BARELY_PLAYED });
    expect(result.current).toBeUndefined();
  });

  test("of a player with no position are none", () => {
    convex.areaOf.mockReturnValue(null);
    expect(per90Of(NEVER_PLAYED).result.current).toEqual({ area: null, ranked: false, figures: [] });
  });

  test("are undefined while the players load, his area asked for meanwhile, so one they don't place waits once", () => {
    convex.everyone.mockReturnValue(undefined);
    const { result, rerender } = per90Of(BARELY_PLAYED);
    expect(result.current).toBeUndefined();
    expect(convex.areaOf).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, playerId: BARELY_PLAYED });
    convex.everyone.mockReturnValue(everyone);
    rerender({ playerId: BARELY_PLAYED });
    expect(result.current).toMatchObject({ area: "defence", ranked: false });
  });
});

test("what stands beside the list is asked for the hour, never the minute, and a kicked-off match goes at its minute", () => {
  const at = (minutes: number) => WEDNESDAY_NOON + minutes * MINUTE_MS;
  const nextFixtures = [{ gameweek: 1, kickoff: at(30) }, { gameweek: 2, kickoff: at(600) }];
  const season = { startYear: 2026, latest: null };
  convex.clubs.mockReturnValue({ season, clubs: [{ clubId: 3, nextFixtures }] });
  convex.flagged.mockReturnValue([{ playerId: 7, availability: "out", availabilityReason: "Knee" }]);
  const { result, rerender } = renderHook(({ now }: { now: number }) => liveScouting.useBesideList(A_LEAGUE_ID, now), { initialProps: { now: at(29) } });
  expect(result.current.nextFixtures!.get(3)).toEqual(nextFixtures);
  expect(result.current.flags).toEqual(new Map([[7, { availability: "out", availabilityReason: "Knee" }]]));
  expect(result.current.season).toEqual(season);
  rerender({ now: at(30) });
  expect(result.current.nextFixtures!.get(3)).toEqual([nextFixtures[1]]);
  for (const [asked] of convex.clubs.mock.calls) expect(asked).toEqual({ leagueId: A_LEAGUE_ID, hour: WEDNESDAY_NOON });
  expect(convex.flagged).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
});
