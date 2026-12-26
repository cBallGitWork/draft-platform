// The admin seam's live wiring, with Convex's queries and mutations faked by name: what a blank
// search asks of the server, the time the feeds are judged at, and what a change resolves with when
// the server makes it, refuses it, or can't be reached.

import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useLiveAdmin } from "../../../src/admin/liveAdmin";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { dubiousGoalRefusals } from "../../../convex/stats/dubiousGoalWords";
import { changeFailedWords } from "../../../src/shared/words";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { NEXT_WAIVER_RUN, SEEDED_LEAGUE, TEST_TOKEN } from "../../support/src/admin.harness";
import { refusals } from "../../../convex/shared/leagueAccess";
import type { Id } from "../../../convex/_generated/dataModel";
import { failsPlainly, refusesInItsOwnWords } from "../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({
  find: vi.fn(),
  feeds: vi.fn(),
  owed: vi.fn(),
  setPosition: vi.fn(),
  setUnplacedArea: vi.fn(),
  approvePlayer: vi.fn(),
  approveClub: vi.fn(),
  setChangeThresholds: vi.fn(),
  setClubColours: vi.fn(),
  forAdmin: vi.fn(),
  setAvailability: vi.fn(),
  platformSettings: vi.fn(),
  savePlatformSettings: vi.fn(),
  gameweekMatches: vi.fn(),
  moveLog: vi.fn(),
  moveMatch: vi.fn(),
  setDeadline: vi.fn(),
  nextDeadline: vi.fn(),
  resetLeague: vi.fn(),
  nextWaiverRun: vi.fn(),
  draftRanking: vi.fn(),
  uploadRanking: vi.fn(),
  playersToRank: vi.fn(),
  seedTestLeague: vi.fn(),
  testLeagueBots: vi.fn(),
  signInAs: vi.fn(),
  latestTestGameweek: vi.fn(),
  playGameweek: vi.fn(),
  fullTime: vi.fn(),
  dubiousGoals: vi.fn(),
  dubiousGoalsCount: vi.fn(),
  settleDubiousGoal: vi.fn(),
}));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "positions/playerPositions:find": convex.find,
      "admin/feeds:feeds": convex.feeds,
      "admin/feeds:owed": convex.owed,
      "availability/availability:forAdmin": convex.forAdmin,
      "admin/platformSettings:settings": convex.platformSettings,
      "gameweeks/matchMoves:gameweekMatches": convex.gameweekMatches,
      "gameweeks/matchMoves:log": convex.moveLog,
      "admin/testLeague:bots": convex.testLeagueBots,
      "admin/testGameweek:latest": convex.latestTestGameweek,
      "stats/dubiousGoals:waiting": convex.dubiousGoals,
      "stats/dubiousGoals:waitingCount": convex.dubiousGoalsCount,
      "draft/draftRanking:view": convex.draftRanking,
      "draft/draftRanking:players": convex.playersToRank,
    },
    mutations: {
      "stats/dubiousGoals:settle": convex.settleDubiousGoal,
      "positions/playerPositions:approvePlayer": convex.approvePlayer,
      "positions/playerPositions:approveClub": convex.approveClub,
      "positions/playerPositions:setPosition": convex.setPosition,
      "positions/playerPositions:removePosition": vi.fn(),
      "positions/unplacedAreas:setUnplacedArea": convex.setUnplacedArea,
      "positions/positionSettings:setApproveMode": vi.fn(),
      "positions/positionSettings:setChangeThresholds": convex.setChangeThresholds,
      "football/clubs/clubKits:set": convex.setClubColours,
      "availability/availability:set": convex.setAvailability,
      "admin/platformSettings:save": convex.savePlatformSettings,
      "admin/bookingLimits:save": vi.fn(),
      "gameweeks/matchMoves:move": convex.moveMatch,
      "admin/matchStatEdits:setStat": vi.fn(),
      "admin/matchStatEdits:clearStat": vi.fn(),
      "admin/matchStatEdits:moveGoal": vi.fn(),
      "admin/matchStatEdits:makeOwnGoal": vi.fn(),
      "admin/matchStatEdits:giveGoalBack": vi.fn(),
      "admin/matchStatEdits:tickWinningGoal": vi.fn(),
      "admin/testMode:setDeadline": convex.setDeadline,
      "admin/testMode:nextDeadline": convex.nextDeadline,
      "admin/testMode:resetLeague": convex.resetLeague,
      "admin/testMode:nextWaiverRun": convex.nextWaiverRun,
      "admin/testLeague:seed": convex.seedTestLeague,
      "admin/testLeague:signInAs": convex.signInAs,
      "admin/testGameweek:play": convex.playGameweek,
      "admin/testGameweek:fullTime": convex.fullTime,
      "draft/draftRanking:upload": convex.uploadRanking,
    },
  }),
);

const seam = () => renderHook(() => useLiveAdmin()).result.current;

test("a search asks positions/playerPositions:find, and blank text asks nothing and finds no one", () => {
  const found = [{ playerId: 3, name: "Woltemade", fullName: "Nick Woltemade", clubId: 4, positions: [] }];
  convex.find.mockReturnValue(found);
  expect(renderHook(() => useLiveAdmin().useFoundPlayers("Woltemade")).result.current).toBe(found);
  expect(convex.find).toHaveBeenLastCalledWith({ text: "Woltemade" });

  expect(renderHook(() => useLiveAdmin().useFoundPlayers("  ")).result.current).toEqual([]);
  expect(convex.find).toHaveBeenLastCalledWith("skip");
});

// #2500: the runs' statuses are asked with no time, so Convex reads them again only when a run is
// logged; only what each feed owes, a few small reads, is asked again each minute.
test("S15.2: the feeds' statuses are asked of admin/feeds:feeds with no time, and what each owes of admin/feeds:owed at the start of each minute", () => {
  const minute = Date.parse("2026-10-17T12:00:00Z");
  vi.useFakeTimers({ now: minute + 40_000 });
  renderHook(() => useLiveAdmin().useFeeds());
  expect(convex.owed).toHaveBeenLastCalledWith({ now: minute });

  act(() => vi.advanceTimersByTime(19_999));
  expect(convex.owed).toHaveBeenLastCalledWith({ now: minute });
  act(() => vi.advanceTimersByTime(1));
  expect(convex.owed).toHaveBeenLastCalledWith({ now: minute + MINUTE_MS });
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(convex.owed).toHaveBeenLastCalledWith({ now: minute + 2 * MINUTE_MS });
  expect(new Set(convex.feeds.mock.calls.map(([args]) => JSON.stringify(args)))).toEqual(new Set(["{}"]));
});

test("S15.2: the feeds are judged at the minute's time from the two reads together", () => {
  const minute = Date.parse("2026-10-17T12:00:00Z");
  vi.useFakeTimers({ now: minute });
  const lastRun = { ranAt: minute - HOUR_MS, failure: null };
  const feed = { feed: "matchStats", lastRun, lastSuccessAt: lastRun.ranAt, lastError: null, failingSince: null, emailedAt: null, lateAfterMs: 5 * MINUTE_MS };
  convex.feeds.mockReturnValue({ feeds: [feed], corrections: [], moreCorrections: false, skippedLeagues: [] });
  const owed = { owedSince: { teamSheets: null }, liveKickoffs: [], unlockedFrom: [{ competition: undefined, fullTimeAt: minute - 30 * MINUTE_MS }], behind: [], moreBehind: false };
  convex.owed.mockReturnValue({ now: minute, ...owed });

  expect(renderHook(() => useLiveAdmin().useFeeds()).result.current?.feeds).toEqual([
    { feed: "matchStats", state: "late", stateSince: expect.any(Number), lastRunAt: lastRun.ranAt, lastSuccessAt: lastRun.ranAt, lastError: null, emailedAt: null },
  ]);
});

test("S20.26: setting a deadline asks admin/testMode:setDeadline for the gameweek and the time", async () => {
  convex.setDeadline.mockResolvedValue(null);
  const at = Date.parse("2026-12-12T14:00:00Z");
  expect(await seam().setDeadline(16, at)).toBeNull();
  expect(convex.setDeadline).toHaveBeenCalledWith({ gameweek: 16, deadline: at });
});

test("S20.26: resetting a league asks admin/testMode:resetLeague for the league", async () => {
  convex.resetLeague.mockResolvedValue(null);
  const leagueId = "mini-beta" as Id<"leagues">;
  expect(await seam().resetLeague(leagueId)).toBeNull();
  expect(convex.resetLeague).toHaveBeenCalledWith({ leagueId });
});

test("S20.26: next deadline asks admin/testMode:nextDeadline, and resolves with the gameweek it moved", async () => {
  convex.nextDeadline.mockResolvedValue(14);
  expect(await seam().nextDeadline()).toBe(14);
  expect(convex.nextDeadline).toHaveBeenCalledWith({});
});

test("S20.26: next waiver run asks admin/testMode:nextWaiverRun for the league, and resolves with the run time it used", async () => {
  convex.nextWaiverRun.mockResolvedValue(NEXT_WAIVER_RUN);
  const leagueId = "mini-beta" as Id<"leagues">;
  expect(await seam().nextWaiverRun(leagueId)).toBe(NEXT_WAIVER_RUN);
  expect(convex.nextWaiverRun).toHaveBeenCalledWith({ leagueId });
});

test("S04.8, S04.40: the ranking is asked of draft/draftRanking:view, uploaded by its upload, and the players to rank read once of its players", async () => {
  convex.draftRanking.mockReturnValue({ players: [{ playerId: 1001, rank: 1 }], uploadedAt: 5 });
  expect(renderHook(() => useLiveAdmin().useDraftRanking()).result.current).toEqual({ ranked: 1, uploadedAt: 5 });
  convex.draftRanking.mockReturnValue(null);
  expect(renderHook(() => useLiveAdmin().useDraftRanking()).result.current).toBeNull();

  convex.uploadRanking.mockResolvedValue({ ok: true, ranked: 1, skipped: [] });
  expect(await seam().uploadRanking("1001,1")).toEqual({ ok: true, ranked: 1, skipped: [] });
  expect(convex.uploadRanking).toHaveBeenCalledWith({ file: "1001,1" });

  const players = [{ player: 1001, name: "Bukayo Saka", club: "Arsenal" }];
  convex.playersToRank.mockReturnValue(players);
  expect(await seam().playersToRank()).toBe(players);
  expect(convex.playersToRank).toHaveBeenCalledWith({});
});

test("S20.48, S20.50: playing a gameweek, ending one and how far it has got ask admin/testGameweek", async () => {
  convex.playGameweek.mockResolvedValue({ gameweek: 14 });
  expect(await seam().testGameweek.play()).toEqual({ gameweek: 14 });
  expect(convex.playGameweek).toHaveBeenCalledWith({});
  await refusesInItsOwnWords({ fake: convex.fullTime, change: () => seam().testGameweek.fullTime(), words: refusals.notAdmin });

  convex.latestTestGameweek.mockReturnValue(null);
  expect(renderHook(() => useLiveAdmin().testGameweek.useLatest()).result.current).toBeNull();
  expect(convex.latestTestGameweek).toHaveBeenLastCalledWith({});
});

test("a change positions/playerPositions:setPosition makes resolves with no problem", async () => {
  convex.setPosition.mockResolvedValue(null);
  expect(await seam().setPosition(3, "SS")).toBeNull();
  expect(convex.setPosition).toHaveBeenCalledWith({ playerId: 3, position: "SS" });
});

test("#911: an unplaced player's area goes to positions/unplacedAreas:setUnplacedArea, null clearing it", async () => {
  convex.setUnplacedArea.mockResolvedValue(null);
  expect(await seam().setUnplacedArea(9, "defence")).toBeNull();
  expect(await seam().setUnplacedArea(9, null)).toBeNull();
  expect(convex.setUnplacedArea.mock.calls).toEqual([[{ playerId: 9, area: "defence" }], [{ playerId: 9, area: null }]]);
});

test("new thresholds go to positions/positionSettings:setChangeThresholds", async () => {
  convex.setChangeThresholds.mockResolvedValue(null);
  expect(await seam().setChangeThresholds({ flagAfter: 2, removeAfter: 5 })).toBeNull();
  expect(convex.setChangeThresholds).toHaveBeenCalledWith({ flagAfter: 2, removeAfter: 5 });
});

test("the site's settings are asked of admin/platformSettings:settings, and saved by admin/platformSettings:save", async () => {
  const settings = { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 90, scoutsPerTeam: 2 };
  convex.platformSettings.mockReturnValue(settings);
  expect(renderHook(() => useLiveAdmin().usePlatformSettings()).result.current).toBe(settings);
  expect(convex.platformSettings).toHaveBeenLastCalledWith({});

  convex.savePlatformSettings.mockResolvedValue(null);
  expect(await seam().savePlatformSettings(settings)).toBeNull();
  expect(convex.savePlatformSettings).toHaveBeenCalledWith(settings);
});

test("#1417: a gameweek's matches are asked of gameweeks/matchMoves:gameweekMatches, and a move resolves with its warnings", async () => {
  renderHook(() => useLiveAdmin().useGameweekMatches(14));
  expect(convex.gameweekMatches).toHaveBeenLastCalledWith({ gameweek: 14 });
  renderHook(() => useLiveAdmin().useMatchMoveLog());
  expect(convex.moveLog).toHaveBeenLastCalledWith({});

  convex.moveMatch.mockResolvedValue({ warnings: ["late"] });
  expect(await seam().moveMatch(142, 15)).toEqual({ warnings: ["late"] });
  expect(convex.moveMatch).toHaveBeenLastCalledWith({ fixtureId: 142, gameweek: 15 });
  await refusesInItsOwnWords({ fake: convex.moveMatch, change: () => seam().moveMatch(142, null), words: refusals.notAdmin });
});

test("a club's colours go to football/clubs/clubKits:set", async () => {
  convex.setClubColours.mockResolvedValue(null);
  const colours = { primary: "#D71920", secondary: "#FFFFFF", pattern: "stripes" as const };
  expect(await seam().setClubColours(999, colours)).toBeNull();
  expect(convex.setClubColours).toHaveBeenCalledWith({ clubId: 999, ...colours });
});

test("a player's availability is asked of availability/availability:forAdmin, and no player asks nothing", () => {
  renderHook(() => useLiveAdmin().useAvailabilityOf(5));
  expect(convex.forAdmin).toHaveBeenLastCalledWith({ playerId: 5 });
  renderHook(() => useLiveAdmin().useAvailabilityOf(null));
  expect(convex.forAdmin).toHaveBeenLastCalledWith("skip");
});

test("an availability set by hand, or given back to the feed, goes to availability/availability:set", async () => {
  convex.setAvailability.mockResolvedValue(null);
  expect(await seam().setAvailability(5, "out")).toBeNull();
  expect(convex.setAvailability).toHaveBeenLastCalledWith({ playerId: 5, availability: "out" });
  expect(await seam().setAvailability(5, null)).toBeNull();
  expect(convex.setAvailability).toHaveBeenLastCalledWith({ playerId: 5, availability: null });
});

test("a change the server refuses resolves with the server's own words", async () => {
  await refusesInItsOwnWords({ fake: convex.approvePlayer, change: () => seam().approvePlayer(3), words: refusals.notAdmin });
});

test("any other failure is logged and said plainly", async () => {
  await failsPlainly({ fake: convex.approveClub, change: () => seam().approveClub(4), doing: "Approving a club", words: changeFailedWords });
});

test("S20.27: seeding a test league asks admin/testLeague:seed, and resolves with the league made", async () => {
  convex.seedTestLeague.mockResolvedValue(SEEDED_LEAGUE);
  expect(await seam().testLeague.seed()).toBe(SEEDED_LEAGUE);
  expect(convex.seedTestLeague).toHaveBeenCalledWith({});
});

test("S20.28: the bots are asked of admin/testLeague:bots, and signing in as one of admin/testLeague:signInAs", async () => {
  convex.testLeagueBots.mockReturnValue([]);
  expect(renderHook(() => useLiveAdmin().testLeague.useBots()).result.current).toEqual([]);

  convex.signInAs.mockResolvedValue({ token: TEST_TOKEN });
  const teamId = "bots-team" as Id<"teams">;
  expect(await seam().testLeague.signInAs(teamId)).toEqual({ token: TEST_TOKEN });
  expect(convex.signInAs).toHaveBeenCalledWith({ teamId });
});

test("S24.19, S24.21: the dubious goals tab reads the goals waiting and their count, and settles one for its goal and man", async () => {
  const waiting = { goals: [], more: false };
  convex.dubiousGoals.mockReturnValue(waiting);
  convex.dubiousGoalsCount.mockReturnValue(3);
  const { dubiousGoals } = seam();
  expect(renderHook(() => dubiousGoals.useWaiting()).result.current).toBe(waiting);
  expect(renderHook(() => dubiousGoals.useWaitingCount()).result.current).toBe(3);

  convex.settleDubiousGoal.mockResolvedValue(null);
  const answer = { fixtureId: 1, eventId: 2, assisterId: null };
  expect(await dubiousGoals.settle(answer)).toBeNull();
  expect(convex.settleDubiousGoal).toHaveBeenCalledWith(answer);
});

test("S24.21: a dubious goal the server won't settle resolves with its reason", async () => {
  const change = () => seam().dubiousGoals.settle({ fixtureId: 1, eventId: 2, assisterId: 3 });
  await refusesInItsOwnWords({ fake: convex.settleDubiousGoal, change, words: dubiousGoalRefusals.closed });
});
