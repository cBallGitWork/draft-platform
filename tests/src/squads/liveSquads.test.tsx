// The squads seam's live wiring, with Convex's queries and mutations faked by name: which server
// function each part reads or calls, what a blank search asks of the server, and what a change
// resolves with when the server makes it, refuses it, or can't be reached.

import { renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { clockHourOf } from "../../../convex/home/homeAt";
import { HOUR_MS } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { useLiveSquads } from "../../../src/squads/liveSquads";
import { squadChangeFailedWords } from "../../../src/squads/words";
import { A_LEAGUE_ID, failsPlainly, refusesInItsOwnWords } from "../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({
  squads: vi.fn(),
  findPlayers: vi.fn(),
  ofTeam: vi.fn(),
  assign: vi.fn(),
  move: vi.fn(),
  release: vi.fn(),
  switchAutoTeam: vi.fn(),
  removeManager: vi.fn(),
}));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: { "squads/squads:squads": convex.squads, "squads/squads:findPlayers": convex.findPlayers, "squads/otherSquad:ofTeam": convex.ofTeam },
    mutations: {
      "squads/squads:assign": convex.assign,
      "squads/squads:move": convex.move,
      "squads/squads:release": convex.release,
      "lineup/autoTeam:set": convex.switchAutoTeam,
      "leagues/teamLeaving:removeManager": convex.removeManager,
    },
  }),
);

const teamId = "team-2" as Id<"teams">;
const playerCode = 1001;
const seam = () => renderHook(() => useLiveSquads()).result.current;
const changeNames = ["assign", "move", "release"] as const;

test("a league's squads are read from squads/squads:squads", () => {
  const squads = { teams: [], unassigned: [] };
  convex.squads.mockReturnValue(squads);
  expect(renderHook(() => useLiveSquads().useSquads(A_LEAGUE_ID)).result.current).toBe(squads);
  expect(convex.squads).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
});

test("the picked team's players are read from squads/otherSquad:ofTeam at the hour, each with his club's next match after now", () => {
  const hour = clockHourOf(Date.now());
  const saka = { code: 1001, name: "Saka", fullName: "Bukayo Saka", positions: ["W"], club: ARSENAL, gone: false, seasonPoints: 12 };
  const later = { gameweek: 9, kickoff: Date.now() + HOUR_MS, opponent: CHELSEA, home: true };
  convex.ofTeam.mockReturnValue({ teamName: "Team 2", players: [{ ...saka, nextFixtures: [{ ...later, kickoff: hour - 1 }, later] }, { ...saka, code: 1002, nextFixtures: [] }] });
  expect(renderHook(() => useLiveSquads().useTeamPlayers(A_LEAGUE_ID, teamId)).result.current).toEqual([
    { ...saka, next: later },
    { ...saka, code: 1002, next: null },
  ]);
  expect(convex.ofTeam).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, teamId, hour });
});

test("a search asks squads/squads:findPlayers, and blank text asks nothing and finds no one", () => {
  const found = [{ code: 1, name: "Saka", fullName: "Bukayo Saka", teamName: null }];
  convex.findPlayers.mockReturnValue(found);
  expect(renderHook(() => useLiveSquads().useFoundPlayers(A_LEAGUE_ID, "Saka")).result.current).toBe(found);
  expect(convex.findPlayers).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, text: "Saka" });

  expect(renderHook(() => useLiveSquads().useFoundPlayers(A_LEAGUE_ID, "  ")).result.current).toEqual([]);
  expect(convex.findPlayers).toHaveBeenLastCalledWith("skip");
});

test.each([
  ["assigning", "assign", () => seam().assign(A_LEAGUE_ID, playerCode, teamId), { leagueId: A_LEAGUE_ID, playerCode, teamId }],
  ["moving", "move", () => seam().move(A_LEAGUE_ID, playerCode, teamId), { leagueId: A_LEAGUE_ID, playerCode, teamId }],
  ["releasing", "release", () => seam().release(A_LEAGUE_ID, playerCode), { leagueId: A_LEAGUE_ID, playerCode }],
] as const)("%s a player calls squads:%s alone, and resolves with no problem", async (_, name, change, args) => {
  convex[name].mockResolvedValue(null);
  expect(await change()).toBeNull();
  expect(convex[name]).toHaveBeenCalledExactlyOnceWith(args);
  for (const other of changeNames.filter((n) => n !== name)) {
    expect(convex[other]).not.toHaveBeenCalled();
  }
});

test("switching a team's auto team calls lineup/autoTeam:set with no end gameweek", async () => {
  convex.switchAutoTeam.mockResolvedValue(null);
  expect(await seam().switchAutoTeam(A_LEAGUE_ID, teamId, true)).toBeNull();
  expect(convex.switchAutoTeam).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, teamId, on: true });
});

test("removing a manager asks leagues/teamLeaving:removeManager for the league and team, and resolves with no problem", async () => {
  convex.removeManager.mockResolvedValue(null);
  expect(await seam().removeManager(A_LEAGUE_ID, teamId, "dan@example.com")).toBeNull();
  expect(convex.removeManager).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, teamId, email: "dan@example.com" });
});

test("a change the server refuses resolves with the server's own words", async () => {
  const refusal = "Saka is already on Team 1. Move him instead.";
  await refusesInItsOwnWords({ fake: convex.assign, change: () => seam().assign(A_LEAGUE_ID, playerCode, teamId), words: refusal });
});

test("any other failure is logged and said plainly", async () => {
  await failsPlainly({ fake: convex.release, change: () => seam().release(A_LEAGUE_ID, playerCode), doing: "Releasing a player", words: squadChangeFailedWords });
});
