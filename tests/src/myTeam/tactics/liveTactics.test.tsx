// The Tactics seam's live wiring (#14), with Convex faked by name: what it asks the server, that a
// refusal comes back as the server's words, and that opening the tab is told to the server (#526).

import { renderHook } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { beforeEach, expect, test, vi } from "vitest";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { liveTactics } from "../../../../src/myTeam/tactics/liveTactics";
import { saveFailedWords } from "../../../../src/myTeam/tactics/words";
import { silenceConsoleError } from "../../../support/console.setup";
import { A_LEAGUE_ID } from "../../../support/src/convexReact.harness";
import { REFUSAL } from "../../../support/src/tacticsScreen.harness";

const convex = vi.hoisted(() => ({ ofMyTeam: vi.fn(), forSlot: vi.fn(), save: vi.fn(), openedTactics: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../../support/src/convexReact.harness")).fakeConvexReact({
    queries: { "lineup/tactics:ofMyTeam": convex.ofMyTeam, "lineup/roleCard:forSlot": convex.forSlot },
    mutations: { "lineup/lineups:save": convex.save, "lineup/lineupDue:openedTactics": convex.openedTactics },
  }),
);

beforeEach(() => {
  convex.openedTactics.mockResolvedValue(null);
});

const NOW = Date.parse("2026-10-24T10:00:00Z");
const LINEUP = { starters: [{ playerCode: 1, area: "goalkeeper", lane: "centre" }] as const, bench: [2] };
/** What the save was made from (spec/05 `S05.55`): the tab's mark and the row's it loaded. */
const BASED_ON = { tab: "tab", seen: "tab:1" };
const changes = () => renderHook(() => liveTactics.useLineupChanges()).result.current;

test("it asks lineup/tactics:ofMyTeam with the league and the hour, and hands on the minute's answer (#2008)", () => {
  const tactics = { kind: "seasonOver" };
  convex.ofMyTeam.mockReturnValue([{ from: NOW, tactics }]);
  expect(renderHook(() => liveTactics.useTactics(A_LEAGUE_ID, NOW + 5 * MINUTE_MS)).result.current).toBe(tactics);
  expect(convex.ofMyTeam).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, hour: NOW });
});

test("S05.25: a minute's turn asks for the same hour, and a deadline inside it moves the tab on to the next gameweek from its minute", () => {
  const deadline = NOW + 30 * MINUTE_MS;
  const before = { kind: "open", gameweek: 9 };
  const after = { kind: "open", gameweek: 10 };
  convex.ofMyTeam.mockReturnValue([{ from: NOW, tactics: before }, { from: deadline, tactics: after }]);
  const { result, rerender } = renderHook(({ now }) => liveTactics.useTactics(A_LEAGUE_ID, now), { initialProps: { now: deadline - MINUTE_MS } });
  expect(result.current).toBe(before);
  rerender({ now: deadline });
  expect(result.current).toBe(after);
  expect(new Set(convex.ofMyTeam.mock.calls.map(([{ hour }]) => hour))).toEqual(new Set([NOW]));
});

test("S14.1: an open role card asks for the same hour each minute, and a patch taking effect inside it turns the card from its minute (#2008)", () => {
  const patchAt = NOW + 20 * MINUTE_MS;
  const before = { roles: [], matches: [] };
  const after = { roles: [], matches: [] };
  convex.forSlot.mockReturnValue([{ from: NOW, card: before }, { from: patchAt, card: after }]);
  const cell = { area: "attack", lane: "centre" } as const;
  const { result, rerender } = renderHook(({ now }) => liveTactics.useRoleCard(A_LEAGUE_ID, 7, cell, [cell], now), { initialProps: { now: patchAt - MINUTE_MS } });
  expect(result.current).toBe(before);
  rerender({ now: patchAt });
  expect(result.current).toBe(after);
  expect(new Set(convex.forSlot.mock.calls.map(([args]) => JSON.stringify(args)))).toEqual(
    new Set([JSON.stringify({ leagueId: A_LEAGUE_ID, playerCode: 7, cell, formation: [cell], hour: NOW })]),
  );
});

test("a save asks lineup/lineups:save with the league and the lineup, and hands on the gameweek it saved from", async () => {
  convex.save.mockResolvedValue(9);
  expect(await changes().save(A_LEAGUE_ID, LINEUP, BASED_ON)).toBe(9);
  expect(convex.save).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, lineup: { starters: [...LINEUP.starters], bench: LINEUP.bench, empty: [] }, basedOn: BASED_ON });
});

test("S05.94 a save sends the slots the lineup leaves empty, so the server keeps them", async () => {
  convex.save.mockResolvedValue(9);
  await changes().save(A_LEAGUE_ID, { ...LINEUP, vacated: [{ area: "goalkeeper", lane: "centre", role: "goalkeeper" }] }, BASED_ON);
  expect(convex.save).toHaveBeenCalledWith(expect.objectContaining({ lineup: expect.objectContaining({ empty: [{ area: "goalkeeper", lane: "centre" }] }) }));
});

test("a refusal comes back as the server's words; any other failure is said plainly", async () => {
  convex.save.mockRejectedValue(new ConvexError(REFUSAL));
  expect(await changes().save(A_LEAGUE_ID, LINEUP, BASED_ON)).toBe(REFUSAL);
  convex.save.mockRejectedValue(new Error("offline"));
  const logged = silenceConsoleError();
  expect(await changes().save(A_LEAGUE_ID, LINEUP, BASED_ON)).toBe(saveFailedWords);
  expect(logged).toHaveBeenCalledOnce();
});

// #1025: the live site's failed save logged this, and the page must never show it (spec/12, The frame).
test("a save failing with Convex's Server Error is said plainly, never in the server's words", async () => {
  convex.save.mockRejectedValue(new Error("[CONVEX M(lineup/lineups:save)] [Request ID: 1a2b3c] Server Error"));
  silenceConsoleError();
  const answer = await changes().save(A_LEAGUE_ID, LINEUP, BASED_ON);
  expect(answer).toBe(saveFailedWords);
  expect(answer).not.toMatch(/Server Error|CONVEX/);
});

test("opening the tab tells lineup/lineupDue:openedTactics once it shows a gameweek, and not with none", () => {
  const { rerender } = renderHook(({ gameweek }) => liveTactics.useTacticsOpened(A_LEAGUE_ID, gameweek), { initialProps: { gameweek: null as number | null } });
  expect(convex.openedTactics).not.toHaveBeenCalled();
  rerender({ gameweek: 9 });
  rerender({ gameweek: 9 });
  expect(convex.openedTactics).toHaveBeenCalledOnce();
  expect(convex.openedTactics).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 9 });
});

test("a deadline passing while the tab stays open tells nothing: only the gameweek the visit began in is opened", () => {
  const { rerender } = renderHook(({ gameweek }) => liveTactics.useTacticsOpened(A_LEAGUE_ID, gameweek), { initialProps: { gameweek: 9 } });
  rerender({ gameweek: 10 });
  expect(convex.openedTactics).toHaveBeenCalledOnce();
  expect(convex.openedTactics).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 9 });
});

test("opening the tab again, a new visit, tells it again", () => {
  renderHook(() => liveTactics.useTacticsOpened(A_LEAGUE_ID, 9)).unmount();
  renderHook(() => liveTactics.useTacticsOpened(A_LEAGUE_ID, 10));
  expect(convex.openedTactics).toHaveBeenCalledTimes(2);
});

test("telling the server the tab is open, when it fails, is logged", async () => {
  const failure = new Error("offline");
  convex.openedTactics.mockRejectedValue(failure);
  const logged = silenceConsoleError();
  renderHook(() => liveTactics.useTacticsOpened(A_LEAGUE_ID, 9));
  await vi.waitFor(() => expect(logged).toHaveBeenCalledWith("Telling the server Tactics was opened failed:", failure));
});

test("a failed tell is tried again on the tab's next change, still of the gameweek the visit began in", async () => {
  convex.openedTactics.mockRejectedValueOnce(new Error("offline"));
  const logged = silenceConsoleError();
  const { rerender } = renderHook(({ gameweek }) => liveTactics.useTacticsOpened(A_LEAGUE_ID, gameweek), { initialProps: { gameweek: 9 } });
  await vi.waitFor(() => expect(logged).toHaveBeenCalledOnce());
  rerender({ gameweek: 10 });
  expect(convex.openedTactics).toHaveBeenCalledTimes(2);
  expect(convex.openedTactics).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 9 });
});
