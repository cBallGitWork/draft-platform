// A tab's own league (#4456): the league saved on the server decides where the app opens, never
// which league a page already open is in.

import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LeaguesSeam } from "../../../src/leagues/seam";
import { useTabLeague } from "../../../src/leagues/tabLeague";

const leagueA = "league-a" as Id<"leagues">;
const leagueB = "league-b" as Id<"leagues">;

type Account = { email: string; switchableLeagueIds: Id<"leagues">[]; currentLeagueId: Id<"leagues"> | null };

const savedOn = (currentLeagueId: Id<"leagues">, switchableLeagueIds = [leagueA, leagueB], email = "dan@example.com"): Account => ({
  email,
  switchableLeagueIds,
  currentLeagueId,
});

function seam(): LeaguesSeam & { switchLeague: ReturnType<typeof vi.fn<LeaguesSeam["switchLeague"]>> } {
  const refusedNever = async () => null;
  return {
    createLeague: refusedNever,
    deleteLeague: refusedNever,
    undoDeletion: refusedNever,
    leaveLeague: refusedNever,
    switchLeague: vi.fn<LeaguesSeam["switchLeague"]>(async () => null),
  };
}

/** A tab, opened with the server's answer `account`, its answer changed by `rerender`. */
function tabOpenedOn(account: Account | undefined, leagues = seam()) {
  return renderHook(({ account }) => useTabLeague(account, leagues), { initialProps: { account } });
}

test("S16.1 #4456: a page open in league A stays in A when the saved league moves to B elsewhere, and a fresh open lands on B", () => {
  const tab = tabOpenedOn(savedOn(leagueA));
  expect(tab.result.current.account?.currentLeagueId).toBe(leagueA);

  tab.rerender({ account: savedOn(leagueB) });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueA);
  expect(tabOpenedOn(savedOn(leagueB)).result.current.account?.currentLeagueId).toBe(leagueB);
});

test("S16.1 #4456: a tab still loading takes the saved league once the answer lands", () => {
  const tab = tabOpenedOn(undefined);
  expect(tab.result.current.account).toBeUndefined();

  tab.rerender({ account: savedOn(leagueB) });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
});

test("S13.20 #4578: opened from an invite's link, the tab takes nothing while the link is checked, then the league the invite saved", () => {
  const leagues = seam();
  const tab = renderHook(({ account, waiting }) => useTabLeague(account, leagues, waiting), {
    initialProps: { account: savedOn(leagueA, [leagueA]), waiting: true },
  });

  tab.rerender({ account: savedOn(leagueB), waiting: false });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
  tab.rerender({ account: savedOn(leagueA), waiting: false });
  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
});

test("S13.10 #4456: switching in this tab moves this tab, once the switch is made", async () => {
  const leagues = seam();
  const tab = tabOpenedOn(savedOn(leagueA), leagues);

  await act(async () => {
    expect(await tab.result.current.leagues.switchLeague(leagueB)).toBeNull();
  });

  expect(leagues.switchLeague).toHaveBeenCalledWith(leagueB);
  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
});

test("S13.10 #4456: a refused switch leaves the tab where it was, with the refusal", async () => {
  const leagues = seam();
  leagues.switchLeague.mockResolvedValue("You're not in this league.");
  const tab = tabOpenedOn(savedOn(leagueA), leagues);

  await act(async () => {
    expect(await tab.result.current.leagues.switchLeague(leagueB)).toBe("You're not in this league.");
  });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueA);
});

test("S16.1 #4456: a tab whose league is no longer one they can be in (left, taken out) moves to the saved one", () => {
  const tab = tabOpenedOn(savedOn(leagueA));

  tab.rerender({ account: savedOn(leagueB, [leagueB]) });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
});

test("S16.1 #4456: signed in as someone else, the tab takes their saved league, not the last person's", () => {
  const tab = tabOpenedOn(savedOn(leagueA));

  tab.rerender({ account: savedOn(leagueB, [leagueA, leagueB], "gareth@example.com") });

  expect(tab.result.current.account?.currentLeagueId).toBe(leagueB);
});
