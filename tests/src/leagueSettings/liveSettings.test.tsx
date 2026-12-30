// League settings' live wiring, with Convex's query and mutation faked by name: which server
// function each part reads or calls, what it judges at the screen's minute, and what a save resolves
// with when the server makes it, refuses it, or can't be reached.

import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf, type LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { useLiveLeagueSettings } from "../../../src/leagueSettings/liveSettings";
import {
  coCommissionerFailedWords,
  draftStartFailedWords,
  maxTeamsFailedWords,
  saveFailedWords,
  scoringStartFailedWords,
  teamOrderFailedWords,
} from "../../../src/leagueSettings/words";
import { handOnFailedWords } from "../../../src/leagueSettings/handOn/words";
import { stepDownFailedWords } from "../../../src/leagueSettings/stepDown/words";
import { refusals } from "../../../convex/shared/leagueAccess";
import { RUNNERS } from "../../support/src/leagueSettings.harness";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { scoringStartRefusals } from "../../../convex/gameweeks/scoringStart";
import type { Id } from "../../../convex/_generated/dataModel";
import { draftOrderRefusals } from "../../../convex/draft/draftOrder";
import { REVISION as revision } from "../../support/src/leagueSettings.harness";
import { A_LEAGUE_ID, failsPlainly, refusesInItsOwnWords } from "../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({
  settings: vi.fn(),
  changeSettings: vi.fn(),
  teamOrder: vi.fn(),
  setTeamOrder: vi.fn(),
  drawTeamOrder: vi.fn(),
  markForCommissioner: vi.fn(),
  scoringStart: vi.fn(),
  gameweeks: vi.fn(),
  setScoringStart: vi.fn(),
  draft: vi.fn(),
  setStart: vi.fn(),
  runners: vi.fn(),
  setMaxTeams: vi.fn(),
  nameCoCommissioner: vi.fn(),
  nameCommissioner: vi.fn(),
  handOnSetUp: vi.fn(),
  stepDownAsCoCommissioner: vi.fn(),
}));
vi.mock("convex/react", async () =>
  (await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: { "rules/leagueSettings:settings": convex.settings, "draft/draftOrder:teamOrder": convex.teamOrder, "gameweeks/scoringStart:ofLeague": convex.scoringStart, "gameweeks/leagueGameweeks:ofLeague": convex.gameweeks, "draft/draftStart:ofLeague": convex.draft, "leagues/leagueRunners:runners": convex.runners },
    mutations: {
      "rules/leagueSettings:changeSettings": convex.changeSettings,
      "draft/draftOrder:setTeamOrder": convex.setTeamOrder,
      "draft/draftOrder:drawTeamOrder": convex.drawTeamOrder,
      "draft/draftCommissioner:markForCommissioner": convex.markForCommissioner,
      "gameweeks/scoringStart:setScoringStart": convex.setScoringStart,
      "draft/draftStart:setStart": convex.setStart,
      "leagues/leagues:setMaxTeams": convex.setMaxTeams,
      "leagues/leagues:nameCoCommissioner": convex.nameCoCommissioner,
      "leagues/leagues:nameCommissioner": convex.nameCommissioner,
      "leagues/leagues:handOnSetUp": convex.handOnSetUp,
      "leagues/leagues:stepDownAsCoCommissioner": convex.stepDownAsCoCommissioner,
    },
  }),
);

const settings: LeagueSettings = { ...leagueSettingsOf(FIRST_RULES), gamesPerGameweek: 2 };
const seam = () => renderHook(() => useLiveLeagueSettings()).result.current;

// The read it removes (#2008): a new minute asks the server nothing new, as settings' arguments stay
// as they were; the gameweek a change applies from is judged again at the new minute.
test("the settings are read from rules/leagueSettings:settings with no minute, and the gameweek a change applies from is judged at the minute", () => {
  vi.useFakeTimers({ now: Date.parse("2026-10-22T09:30:42Z") });
  // Gameweek 8 locks at the next minute: a change applies from 8 until then, and from 9 after.
  const deadline = Date.parse("2026-10-22T09:31:00Z");
  const gameweeks = [{ gameweek: 7, deadline: deadline - WEEK_MS }, { gameweek: 8, deadline }, { gameweek: 9, deadline: deadline + WEEK_MS }];
  convex.settings.mockReturnValue({ part: settings, revision, changesFrom: { inForce: gameweeks, own: gameweeks, waiting: 1, firstKickoffs: [], passed: [] } });

  const { result } = renderHook(() => useLiveLeagueSettings().useSettings(A_LEAGUE_ID));
  expect(result.current).toEqual({ part: settings, revision, changesFrom: 8, changesFromUnder: expect.any(Function), formatFrom: 8 });
  convex.settings.mockClear();
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(result.current?.changesFrom).toBe(9);
  expect(convex.settings.mock.calls).toEqual([[{ leagueId: A_LEAGUE_ID }]]);
});

test("S03.11: a change is judged under the deadline being typed, and a format change from the next gameweek under the rules in force (#4637)", () => {
  vi.useFakeTimers({ now: Date.parse("2026-10-22T09:30:42Z") });
  // Gameweek 8 kicks off in half an hour: its 15-minute deadline is still to come, a day's has gone.
  const kickoff = Date.parse("2026-10-22T10:00:00Z");
  const firstKickoffs = [{ gameweek: 8, kickoff }, { gameweek: 9, kickoff: kickoff + WEEK_MS }];
  const gameweeks = firstKickoffs.map(({ gameweek, kickoff: first }) => ({ gameweek, deadline: first - 15 * MINUTE_MS }));
  convex.settings.mockReturnValue({ part: settings, revision, changesFrom: { inForce: gameweeks, own: gameweeks, waiting: 1, firstKickoffs, passed: [] } });

  const { result } = renderHook(() => useLiveLeagueSettings().useSettings(A_LEAGUE_ID));
  expect(result.current?.changesFromUnder?.({ minutesBeforeFirstKickoff: 15 })).toBe(8);
  expect(result.current?.changesFromUnder?.({ minutesBeforeFirstKickoff: 24 * 60 })).toBe(9);
  expect(result.current?.formatFrom).toBe(8);
});

test("saving calls rules/leagueSettings:changeSettings with the rules row it was edited from, and resolves with the gameweek it applies from", async () => {
  convex.changeSettings.mockResolvedValue({ fromGameweek: 9 });
  expect(await seam().save(A_LEAGUE_ID, settings, revision)).toEqual({ fromGameweek: 9 });
  expect(convex.changeSettings).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, settings, revision });
});

test("a save the server refuses resolves with the server's own words", async () => {
  const refusal = "The head-to-head games each team plays a gameweek must be a whole number, 1 or more, not 0.";
  await refusesInItsOwnWords({ fake: convex.changeSettings, change: () => seam().save(A_LEAGUE_ID, settings, revision), words: refusal });
});

test("any other failure is logged and said plainly", async () => {
  await failsPlainly({ fake: convex.changeSettings, change: () => seam().save(A_LEAGUE_ID, settings, revision), doing: "Saving the league settings", words: saveFailedWords });
});

test("the commissioner's draft order is read from draft/draftOrder:teamOrder", () => {
  const order = { teams: [{ teamId: "team-1", name: "Saka Potatoes" }], started: false, over: false };
  convex.teamOrder.mockReturnValue(order);

  expect(renderHook(() => useLiveLeagueSettings().useTeamOrder(A_LEAGUE_ID)).result.current).toBe(order);
  expect(convex.teamOrder).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
});

test("saving the draft order calls draft/draftOrder:setTeamOrder, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  const teamIds = ["team-2", "team-1"] as Id<"teams">[];
  convex.setTeamOrder.mockResolvedValueOnce(null);
  expect(await seam().saveTeamOrder(A_LEAGUE_ID, teamIds)).toBeNull();
  expect(convex.setTeamOrder).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, teamIds });

  await refusesInItsOwnWords({ fake: convex.setTeamOrder, change: () => seam().saveTeamOrder(A_LEAGUE_ID, teamIds), words: draftOrderRefusals.teamsChanged });

  await failsPlainly({ fake: convex.setTeamOrder, change: () => seam().saveTeamOrder(A_LEAGUE_ID, teamIds), doing: "Saving the draft order", words: teamOrderFailedWords });
});

test("drawing the draft order calls draft/draftOrder:drawTeamOrder, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.drawTeamOrder.mockResolvedValueOnce(null);
  expect(await seam().drawTeamOrder(A_LEAGUE_ID)).toBeNull();
  expect(convex.drawTeamOrder).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID });

  await refusesInItsOwnWords({ fake: convex.drawTeamOrder, change: () => seam().drawTeamOrder(A_LEAGUE_ID), words: draftOrderRefusals.started });

  await failsPlainly({ fake: convex.drawTeamOrder, change: () => seam().drawTeamOrder(A_LEAGUE_ID), doing: "Drawing the draft order", words: teamOrderFailedWords });
});

test("S04.31 an I'll pick tick calls draft/draftCommissioner:markForCommissioner, and resolves with null or the server's refusal", async () => {
  const teamId = "team-3" as Id<"teams">;
  convex.markForCommissioner.mockResolvedValueOnce(null);
  expect(await seam().markForCommissioner(A_LEAGUE_ID, teamId, true)).toBeNull();
  expect(convex.markForCommissioner).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, teamId, marked: true });

  await refusesInItsOwnWords({ fake: convex.markForCommissioner, change: () => seam().markForCommissioner(A_LEAGUE_ID, teamId, false), words: draftOrderRefusals.started });
});

test("the scoring start is read from gameweeks/scoringStart:ofLeague", () => {
  const view = { start: 8, ticked: [{ gameweek: 8, deadline: null }], seasonBegun: false, stillToDraft: false };
  convex.scoringStart.mockReturnValue(view);

  expect(renderHook(() => useLiveLeagueSettings().useScoringStart(A_LEAGUE_ID)).result.current).toBe(view);
  expect(convex.scoringStart).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
});

test("S04.12: the Gameweeks widget's gameweeks are read from gameweeks/leagueGameweeks:ofLeague", () => {
  const gameweeks = [{ gameweek: 8, used: false, deadline: null }];
  convex.gameweeks.mockReturnValue(gameweeks);

  expect(renderHook(() => useLiveLeagueSettings().useGameweeks(A_LEAGUE_ID)).result.current).toBe(gameweeks);
  expect(convex.gameweeks).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
});

test("setting the scoring start calls gameweeks/scoringStart:setScoringStart, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.setScoringStart.mockResolvedValueOnce(null);
  expect(await seam().setScoringStart(A_LEAGUE_ID, 8)).toBeNull();
  expect(convex.setScoringStart).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, gameweek: 8 });

  await refusesInItsOwnWords({ fake: convex.setScoringStart, change: () => seam().setScoringStart(A_LEAGUE_ID, 8), words: scoringStartRefusals.begun(8) });

  await failsPlainly({ fake: convex.setScoringStart, change: () => seam().setScoringStart(A_LEAGUE_ID, 8), doing: "Setting the scoring start", words: scoringStartFailedWords });
});

test("the draft's start is read from draft/draftStart:ofLeague: a waiting draft's date, and any other as started", () => {
  const startsAt = Date.parse("2026-11-15T19:00:00Z");
  const order = [{ teamId: "team-1", name: "Saka Potatoes" }];
  convex.draft.mockReturnValue({ status: "waiting", startsAt, rounds: null, order });
  expect(renderHook(() => useLiveLeagueSettings().useDraftStart(A_LEAGUE_ID)).result.current).toEqual({ startsAt, started: false, over: false, rounds: null, teams: 1 });
  expect(convex.draft).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });

  convex.draft.mockReturnValue({ status: "ending", startedAt: startsAt, rounds: 15, order, picksMade: 15, endsAt: startsAt });
  expect(renderHook(() => useLiveLeagueSettings().useDraftStart(A_LEAGUE_ID)).result.current).toEqual({ startsAt: null, started: true, over: false, rounds: 15, teams: 1 });

  convex.draft.mockReturnValue({ status: "over", startedAt: startsAt, rounds: 15, order, picksMade: 15 });
  expect(renderHook(() => useLiveLeagueSettings().useDraftStart(A_LEAGUE_ID)).result.current).toEqual({ startsAt: null, started: true, over: true, rounds: 15, teams: 1 });

  convex.draft.mockReturnValue(undefined);
  expect(renderHook(() => useLiveLeagueSettings().useDraftStart(A_LEAGUE_ID)).result.current).toBeUndefined();
});

test("setting the draft's start calls draft/draftStart:setStart, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  const startsAt = Date.parse("2026-11-15T19:00:00Z");
  convex.setStart.mockResolvedValueOnce(null);
  expect(await seam().setDraftStart(A_LEAGUE_ID, startsAt, null)).toBeNull();
  expect(convex.setStart).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, startsAt, from: null });

  convex.setStart.mockResolvedValueOnce(null);
  expect(await seam().setDraftStart(A_LEAGUE_ID, null, startsAt)).toBeNull();
  expect(convex.setStart).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, startsAt: null, from: startsAt });

  convex.setStart.mockResolvedValueOnce({ setNow: startsAt });
  expect(await seam().setDraftStart(A_LEAGUE_ID, null, null)).toEqual({ setNow: startsAt });

  await refusesInItsOwnWords({ fake: convex.setStart, change: () => seam().setDraftStart(A_LEAGUE_ID, startsAt, null), words: draftStartRefusals.notAhead });

  await failsPlainly({ fake: convex.setStart, change: () => seam().setDraftStart(A_LEAGUE_ID, startsAt, null), doing: "Setting the draft's start", words: draftStartFailedWords });
});

test("S01.10: the League tab's runners are read from leagues/leagueRunners:runners", () => {
  convex.runners.mockReturnValue(RUNNERS);

  expect(renderHook(() => useLiveLeagueSettings().useRunners(A_LEAGUE_ID)).result.current).toBe(RUNNERS);
  expect(convex.runners).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID });
});

test("S01.10: setting most teams calls leagues/leagues:setMaxTeams, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.setMaxTeams.mockResolvedValueOnce(null);
  expect(await seam().setMaxTeams(A_LEAGUE_ID, 6)).toBeNull();
  expect(convex.setMaxTeams).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, maxTeams: 6 });

  await refusesInItsOwnWords({ fake: convex.setMaxTeams, change: () => seam().setMaxTeams(A_LEAGUE_ID, 30), words: refusals.maxOutOfRange });

  await failsPlainly({ fake: convex.setMaxTeams, change: () => seam().setMaxTeams(A_LEAGUE_ID, 6), doing: "Setting the most teams", words: maxTeamsFailedWords });
});

test("S01.10: naming the co-commissioner calls leagues/leagues:nameCoCommissioner, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.nameCoCommissioner.mockResolvedValueOnce(null);
  expect(await seam().nameCoCommissioner(A_LEAGUE_ID, null)).toBeNull();
  expect(convex.nameCoCommissioner).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, email: null });

  await refusesInItsOwnWords({ fake: convex.nameCoCommissioner, change: () => seam().nameCoCommissioner(A_LEAGUE_ID, "sam@example.com"), words: refusals.notNamer });

  await failsPlainly({
    fake: convex.nameCoCommissioner,
    change: () => seam().nameCoCommissioner(A_LEAGUE_ID, "sam@example.com"),
    doing: "Naming the co-commissioner",
    words: coCommissionerFailedWords,
  });
});

test("S01.5: handing the league on calls leagues/leagues:nameCommissioner, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.nameCommissioner.mockResolvedValueOnce(null);
  expect(await seam().nameCommissioner(A_LEAGUE_ID, "jamie@example.com")).toBeNull();
  expect(convex.nameCommissioner).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, email: "jamie@example.com" });

  const change = () => seam().nameCommissioner(A_LEAGUE_ID, "jamie@example.com");
  await refusesInItsOwnWords({ fake: convex.nameCommissioner, change, words: refusals.notNamer });
  await failsPlainly({ fake: convex.nameCommissioner, change, doing: "Handing the league on", words: handOnFailedWords });
});

test("S01.11: handing on a league with no commissioner calls leagues/leagues:handOnSetUp, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.handOnSetUp.mockResolvedValueOnce(null);
  expect(await seam().handOnSetUp(A_LEAGUE_ID, "lou.b@example.com")).toBeNull();
  expect(convex.handOnSetUp).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID, email: "lou.b@example.com" });

  const change = () => seam().handOnSetUp(A_LEAGUE_ID, "lou.b@example.com");
  await refusesInItsOwnWords({ fake: convex.handOnSetUp, change, words: refusals.notSettingUp });
  await failsPlainly({ fake: convex.handOnSetUp, change, doing: "Handing the league on", words: handOnFailedWords });
});

test("S25.10: the co-commissioner stepping down calls leagues/leagues:stepDownAsCoCommissioner, and resolves with null, the server's refusal, or the failure said plainly", async () => {
  convex.stepDownAsCoCommissioner.mockResolvedValueOnce(null);
  expect(await seam().stepDownAsCoCommissioner(A_LEAGUE_ID)).toBeNull();
  expect(convex.stepDownAsCoCommissioner).toHaveBeenCalledExactlyOnceWith({ leagueId: A_LEAGUE_ID });

  const change = () => seam().stepDownAsCoCommissioner(A_LEAGUE_ID);
  await refusesInItsOwnWords({ fake: convex.stepDownAsCoCommissioner, change, words: refusals.notCoCommissioner });
  await failsPlainly({ fake: convex.stepDownAsCoCommissioner, change, doing: "Stepping down", words: stepDownFailedWords });
});
