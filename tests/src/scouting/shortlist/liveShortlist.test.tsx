// The shortlist seam's live wiring, with Convex faked by name: what it asks the server, and that a
// refusal comes back as the server's words.

import { renderHook } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { expect, test, vi } from "vitest";
import { liveShortlist } from "../../../../src/scouting/shortlist/liveShortlist";
import { shortlistChangeFailedWords } from "../../../../src/scouting/shortlist/words";
import { silenceConsoleError } from "../../../support/console.setup";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { A_LEAGUE_ID } from "../../../support/src/convexReact.harness";
import { GAMEWEEK_12_CLOCK, THURSDAYS_RUN, WEDNESDAY_NOON } from "../../../support/src/waiverClock.harness";

const convex = vi.hoisted(() => ({ mine: vi.fn(), clock: vi.fn(), add: vi.fn(), remove: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../../support/src/convexReact.harness")).fakeConvexReact({
    queries: { "scouting/shortlist:mine": convex.mine, "waivers/waiverClock:clockOf": convex.clock },
    mutations: { "scouting/shortlist:add": convex.add, "scouting/shortlist:remove": convex.remove },
  }),
);

const changes = () => renderHook(() => liveShortlist.useShortlistChanges()).result.current;

test("it asks scouting/shortlist:mine with the league, and hands on what comes back", () => {
  const list = [{ playerId: 1, onWaivers: null }];
  convex.mine.mockReturnValue(list);
  expect(renderHook(() => liveShortlist.useShortlist(A_LEAGUE_ID)).result.current).toEqual(list);
  expect(convex.mine).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
});

test("a shortlisted player on waivers gets the run that can first take him, as the list has it; someone running no team still has none", () => {
  vi.useFakeTimers({ now: WEDNESDAY_NOON });
  convex.mine.mockReturnValue([{ playerId: 1, onWaivers: { claimableFrom: 0 } }]);
  convex.clock.mockReturnValue(GAMEWEEK_12_CLOCK);
  const shortlist = () => renderHook(() => liveShortlist.useShortlist(A_LEAGUE_ID)).result.current;
  expect(shortlist()).toEqual([{ playerId: 1, onWaivers: { firstRun: THURSDAYS_RUN } }]);
  convex.mine.mockReturnValue(null);
  expect(shortlist()).toBeNull();
  vi.useRealTimers();
});

test("add and remove ask their mutations with the league and the player", async () => {
  convex.add.mockResolvedValue(null);
  convex.remove.mockResolvedValue(null);
  expect(await changes().add(A_LEAGUE_ID, 7)).toBeNull();
  expect(await changes().remove(A_LEAGUE_ID, 7)).toBeNull();
  expect(convex.add).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, playerId: 7 });
  expect(convex.remove).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, playerId: 7 });
});

test("a refusal comes back as the server's words; any other failure is said plainly", async () => {
  convex.add.mockRejectedValue(new ConvexError(refusals.runsNoTeam));
  expect(await changes().add(A_LEAGUE_ID, 7)).toBe(refusals.runsNoTeam);
  convex.remove.mockRejectedValue(new Error("offline"));
  const logged = silenceConsoleError();
  expect(await changes().remove(A_LEAGUE_ID, 7)).toBe(shortlistChangeFailedWords);
  expect(logged).toHaveBeenCalledOnce();
});
