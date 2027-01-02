import { useConvex, useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { feedsReportAt } from "../../convex/admin/feedState";
import { answerOf, refusalOf } from "../shared/refusal";
import type { AdminSeam } from "./seam";
import { useLiveDubiousGoals } from "./dubiousGoalsTab/liveDubiousGoals";
import { useLiveTestLeague } from "./testLeague/liveTestLeague";
import { useLiveTestGameweek } from "./testGameweek/liveTestGameweek";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { changeFailedWords } from "../shared/words";

const useQueue: AdminSeam["useQueue"] = () => useQuery(api.positions.playerPositions.queue, {});

/** Each feed's status, read again only when a run is logged, judged against the minute's read of
 *  what each owes (#2500), the last one held while the next loads, so the page doesn't blank. */
const useFeeds: AdminSeam["useFeeds"] = () => {
  const read = useQuery(api.admin.feeds.feeds, {});
  const owed = useLastLoaded(useQuery(api.admin.feeds.owed, { now: useMinute() }));
  return useMemo(() => (read === undefined || owed === undefined ? undefined : feedsReportAt(read, owed)), [read, owed]);
};

const useClubPoints: AdminSeam["useClubPoints"] = () => useQuery(api.football.competitionTable.standings.clubPoints, {});

const useSetByHand: AdminSeam["useSetByHand"] = () => useQuery(api.availability.availability.setByHand, {});

const usePlatformSettings: AdminSeam["usePlatformSettings"] = () => useQuery(api.admin.platformSettings.settings, {});

const useBookingLimits: AdminSeam["useBookingLimits"] = () => useQuery(api.admin.bookingLimits.limits, {});

const useGameweeks: AdminSeam["useGameweeks"] = () => useQuery(api.football.competitionTable.rounds.firstKickoffs, {});

const useGameweekMatches: AdminSeam["useGameweekMatches"] = (gameweek) => useQuery(api.gameweeks.matchMoves.gameweekMatches, { gameweek });

const useMatchMoveLog: AdminSeam["useMatchMoveLog"] = () => useQuery(api.gameweeks.matchMoves.log, {});

const useMatchMarks: AdminSeam["useMatchMarks"] = () => useQuery(api.admin.matchStatReads.tabMarks, {});

/** No match asks the server nothing. */
const useMatch: AdminSeam["useMatch"] = (fixtureId) => useQuery(api.admin.matchStatReads.matchOf, fixtureId === null ? "skip" : { fixtureId });
const usePlayerMatchStats: AdminSeam["usePlayerMatchStats"] = (fixtureId, playerId) => useQuery(api.admin.matchStatReads.playerStatsOf, { fixtureId, playerId });

const useTestModeOn: AdminSeam["useTestModeOn"] = () => useQuery(api.admin.testMode.isOn, {});

/** The ranking held, its count and when it went up. */
const useDraftRanking: AdminSeam["useDraftRanking"] = () => {
  const ranking = useQuery(api.draft.draftRanking.view, {});
  return useMemo(() => ranking && { ranked: ranking.players.length, uploadedAt: ranking.uploadedAt }, [ranking]);
};

const useTestLeagues: AdminSeam["useTestLeagues"] = () => useQuery(api.admin.testMode.leagues, {});

/** No player asks the server nothing. */
const useAvailabilityOf: AdminSeam["useAvailabilityOf"] = (code) => useQuery(api.availability.availability.forAdmin, code === null ? "skip" : { playerId: code });

const usePlayer: AdminSeam["usePlayer"] = (code) => useQuery(api.positions.playerPositions.ofPlayer, { playerId: code });

/** Blank text asks the server nothing, and finds no one. */
const useFoundPlayers: AdminSeam["useFoundPlayers"] = (text) => {
  const blank = !text.trim();
  const found = useQuery(api.positions.playerPositions.find, blank ? "skip" : { text });
  return blank ? [] : found;
};

/** The admin's seam filled in by Convex. A refusal comes back as the server's own words; any other
 *  failure is logged and said plainly. */
export function useLiveAdmin(): AdminSeam {
  const approvePlayer = useMutation(api.positions.playerPositions.approvePlayer);
  const approveClub = useMutation(api.positions.playerPositions.approveClub);
  const setPosition = useMutation(api.positions.playerPositions.setPosition);
  const removePosition = useMutation(api.positions.playerPositions.removePosition);
  const setUnplacedArea = useMutation(api.positions.unplacedAreas.setUnplacedArea);
  const setNameByHand = useMutation(api.football.clubs.wholeNames.setNameByHand);
  const setApproveMode = useMutation(api.positions.positionSettings.setApproveMode);
  const setChangeThresholds = useMutation(api.positions.positionSettings.setChangeThresholds);
  const setClubColours = useMutation(api.football.clubs.clubKits.set);
  const setClubPoints = useMutation(api.football.competitionTable.clubPointsOverrides.set);
  const setAvailability = useMutation(api.availability.availability.set);
  const savePlatformSettings = useMutation(api.admin.platformSettings.save);
  const saveBookingLimits = useMutation(api.admin.bookingLimits.save);
  const moveMatch = useMutation(api.gameweeks.matchMoves.move);
  const saveMatchStats = useMutation(api.admin.matchStatEdits.saveStats);
  const moveGoal = useMutation(api.admin.matchStatEdits.moveGoal);
  const makeOwnGoal = useMutation(api.admin.matchStatEdits.makeOwnGoal);
  const giveGoalBack = useMutation(api.admin.matchStatEdits.giveGoalBack);
  const tickWinningGoal = useMutation(api.admin.matchStatEdits.tickWinningGoal);
  const setDeadline = useMutation(api.admin.testMode.setDeadline);
  const nextDeadline = useMutation(api.admin.testMode.nextDeadline);
  const resetLeague = useMutation(api.admin.testMode.resetLeague);
  const nextWaiverRun = useMutation(api.admin.testMode.nextWaiverRun);
  const uploadRanking = useMutation(api.draft.draftRanking.upload);
  const convex = useConvex();
  const dubiousGoals = useLiveDubiousGoals();
  const testLeague = useLiveTestLeague();
  const testGameweek = useLiveTestGameweek();
  return useMemo(
    () => ({
      useQueue,
      useTestModeOn,
      useTestLeagues,
      useGameweeks,
      useGameweekMatches,
      useMatchMoveLog,
      useMatchMarks,
      useMatch,
      usePlayerMatchStats,
      useFoundPlayers,
      usePlayer,
      useFeeds,
      useSetByHand,
      useAvailabilityOf,
      usePlatformSettings,
      approvePlayer: (code) => refusalOf(() => approvePlayer({ playerId: code }), "Approving a player", changeFailedWords),
      approveClub: (clubId) => refusalOf(() => approveClub({ clubId }), "Approving a club", changeFailedWords),
      setPosition: (code, position) => refusalOf(() => setPosition({ playerId: code, position }), "Setting a position", changeFailedWords),
      removePosition: (code, position) => refusalOf(() => removePosition({ playerId: code, position }), "Removing a position", changeFailedWords),
      setUnplacedArea: (code, area) => refusalOf(() => setUnplacedArea({ playerId: code, area }), "Setting a player's area", changeFailedWords),
      setNameByHand: (playerId, byHand) => refusalOf(() => setNameByHand({ playerId, byHand }), "Setting how a player's name shows", changeFailedWords),
      setApproveMode: (approveMode) => refusalOf(() => setApproveMode({ approveMode }), "Changing the approve mode", changeFailedWords),
      setChangeThresholds: (thresholds) => refusalOf(() => setChangeThresholds(thresholds), "Changing the thresholds", changeFailedWords),
      setClubColours: (code, colours) => refusalOf(() => setClubColours({ clubId: code, ...colours }), "Setting a club's colours", changeFailedWords),
      useClubPoints,
      setClubPoints: (clubId, points) => refusalOf(() => setClubPoints({ clubId, points }), "Setting a club's points", changeFailedWords),
      setAvailability: (code, availability, sidelineKind) => refusalOf(() => setAvailability({ playerId: code, availability, sidelineKind }), "Setting a player's availability", changeFailedWords),
      savePlatformSettings: (settings) => refusalOf(() => savePlatformSettings(settings), "Saving the site's settings", changeFailedWords),
      useBookingLimits,
      saveBookingLimits: (competition, limits) => refusalOf(() => saveBookingLimits({ competition, limits: [...limits] }), "Saving the booking limits", changeFailedWords),
      moveMatch: (fixtureId, gameweek) => answerOf(() => moveMatch({ fixtureId, gameweek }), "Moving a match", changeFailedWords),
      saveMatchStats: (fixtureId, playerId, figures) => refusalOf(() => saveMatchStats({ fixtureId, playerId, figures }), "Saving a man's match stats", changeFailedWords),
      moveLocks: (fixtureId, gameweek) => answerOf(() => convex.query(api.gameweeks.matchMoves.moveLocks, { fixtureId, gameweek }), "Reading what a move locks", changeFailedWords),
      moveGoal: (fixtureId, eventId, playerId) => refusalOf(() => moveGoal({ fixtureId, eventId, playerId }), "Giving a goal to another man", changeFailedWords),
      makeOwnGoal: (fixtureId, eventId, playerId) => refusalOf(() => makeOwnGoal({ fixtureId, eventId, playerId }), "Making a goal an own goal", changeFailedWords),
      giveGoalBack: (fixtureId, eventId) => refusalOf(() => giveGoalBack({ fixtureId, eventId }), "Giving a goal back", changeFailedWords),
      tickWinningGoal: (fixtureId, eventId) => refusalOf(() => tickWinningGoal({ fixtureId, eventId }), "Ticking the winning goal", changeFailedWords),
      setDeadline: (gameweek, deadline) => refusalOf(() => setDeadline({ gameweek, deadline }), "Setting a deadline", changeFailedWords),
      nextDeadline: () => answerOf(() => nextDeadline({}), "Moving on to the next deadline", changeFailedWords),
      resetLeague: (leagueId) => refusalOf(() => resetLeague({ leagueId }), "Resetting a league", changeFailedWords),
      nextWaiverRun: (leagueId) => answerOf(() => nextWaiverRun({ leagueId }), "Settling bids", changeFailedWords),
      useDraftRanking,
      uploadRanking: (file) => answerOf(() => uploadRanking({ file }), "Uploading the draft ranking", changeFailedWords),
      playersToRank: () => answerOf(() => convex.query(api.draft.draftRanking.players, {}), "Reading the players to rank", changeFailedWords),
      dubiousGoals,
      testLeague,
      testGameweek,
    }),
    [
      setDeadline,
      nextDeadline,
      resetLeague,
      nextWaiverRun,
      uploadRanking,
      convex,
      dubiousGoals,
      testLeague,
      testGameweek,
      approvePlayer,
      approveClub,
      setPosition,
      removePosition,
      setUnplacedArea,
      setNameByHand,
      setApproveMode,
      setChangeThresholds,
      setClubColours,
      setClubPoints,
      setAvailability,
      savePlatformSettings,
      saveBookingLimits,
      moveMatch,
      saveMatchStats,
      moveGoal,
      makeOwnGoal,
      giveGoalBack,
      tickWinningGoal,
    ],
  );
}
