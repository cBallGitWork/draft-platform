// The leagues seam's live wiring, with Convex's mutation faked: what creating a league resolves
// with when the server makes it, refuses it, or can't be reached, deleting one and undoing it, and
// switching league (#76).

import { renderHook } from "@testing-library/react";
import { refusals } from "../../../convex/shared/leagueAccess";
import { expect, test, vi } from "vitest";
import { useLiveLeagues } from "../../../src/leagues/liveLeagues";
import { createFailedWords, deleteFailedWords, leaveFailedWords, switchFailedWords, undoFailedWords } from "../../../src/leagues/words";
import { A_LEAGUE_ID, failsPlainly, refusesInItsOwnWords } from "../../support/src/convexReact.harness";

const create = vi.hoisted(() => vi.fn());
const deleteLeague = vi.hoisted(() => vi.fn());
const undo = vi.hoisted(() => vi.fn());
const switchTo = vi.hoisted(() => vi.fn());
const leave = vi.hoisted(() => vi.fn());
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    mutations: {
      "leagues/leagues:create": create,
      "leagues/leagueDeletion:deleteLeague": deleteLeague,
      "leagues/leagueDeletion:undo": undo,
      "leagues/lastLeague:switchTo": switchTo,
      "leagues/teamLeaving:leave": leave,
    },
  }),
);

const newLeague = { name: "Mini beta", maxTeams: 4, commissionerEmail: "commish@example.com", noCommissioner: false, classic: false };
const createLeague = () => renderHook(useLiveLeagues).result.current.createLeague(newLeague);

test("a league the server makes resolves with no problem", async () => {
  create.mockResolvedValue("league-id");
  expect(await createLeague()).toBeNull();
  expect(create).toHaveBeenCalledWith(newLeague);
});

test("a league the server refuses resolves with the server's own words", async () => {
  await refusesInItsOwnWords({ fake: create, change: createLeague, words: refusals.notAdmin });
});

test("any other failure is logged and said plainly", async () => {
  await failsPlainly({ fake: create, change: createLeague, doing: "Creating a league", words: createFailedWords });
});

const liveActions = () => renderHook(useLiveLeagues).result.current;

test.each([
  ["deleting", () => liveActions().deleteLeague(A_LEAGUE_ID), deleteLeague],
  ["undoing", () => liveActions().undoDeletion(A_LEAGUE_ID), undo],
  ["switching to", () => liveActions().switchLeague(A_LEAGUE_ID), switchTo],
  ["leaving", () => liveActions().leaveLeague(A_LEAGUE_ID), leave],
])("%s a league asks the server with its id, and resolves with no problem", async (_, change, mutation) => {
  mutation.mockResolvedValue(null);
  expect(await change()).toBeNull();
  expect(mutation).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID });
});

test.each([
  ["Deleting a league", () => liveActions().deleteLeague(A_LEAGUE_ID), deleteLeague, deleteFailedWords],
  ["Undoing a league's deletion", () => liveActions().undoDeletion(A_LEAGUE_ID), undo, undoFailedWords],
  ["Switching league", () => liveActions().switchLeague(A_LEAGUE_ID), switchTo, switchFailedWords],
  ["Leaving a league", () => liveActions().leaveLeague(A_LEAGUE_ID), leave, leaveFailedWords],
])("%s failing for any other reason is logged and said plainly", async (doing, change, mutation, words) => {
  await failsPlainly({ fake: mutation, change, doing, words });
});

test("a switch the server refuses resolves with the server's own words", async () => {
  await refusesInItsOwnWords({ fake: switchTo, change: () => liveActions().switchLeague(A_LEAGUE_ID), words: refusals.notInLeague });
});

test("leaving a league the server refuses resolves with the server's own words", async () => {
  await refusesInItsOwnWords({ fake: leave, change: () => liveActions().leaveLeague(A_LEAGUE_ID), words: refusals.runsNoTeam });
});
