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
const useMatch: AdminSeam["useMatch"] = (fixtureCode) => useQuery(api.admin.matchStatReads.matchOf, fixtureCode === null ? "skip" : { fixtureCode });
const usePlayerMatchStats: AdminSeam["usePlayerMatchStats"] = (fixtureCode, playerCode) => useQuery(api.admin.matchStatReads.playerStatsOf, { fixtureCode, playerCode });

const useTestModeOn: AdminSeam["useTestModeOn"] = () => useQuery(api.admin.testMode.isOn, {});

/** The ranking held, its count and when it went up. */
const useDraftRanking: AdminSeam["useDraftRanking"] = () => {
  const ranking = useQuery(api.draft.draftRanking.view, {});
  return useMemo(() => ranking && { ranked: ranking.players.length, uploadedAt: ranking.uploadedAt }, [ranking]);
};

const useTestLeagues: AdminSeam["useTestLeagues"] = () => useQuery(api.admin.testMode.leagues, {});

/** No player asks the server nothing. */
const useAvailabilityOf: AdminSeam["useAvailabilityOf"] = (code) => useQuery(api.availability.availability.forAdmin, code === null ? "skip" : { code });

const usePlayer: AdminSeam["usePlayer"] = (code) => useQuery(api.positions.playerPositions.ofPlayer, { code });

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
  const setApproveMode = useMutation(api.positions.positionSettings.setApproveMode);
  const setChangeThresholds = useMutation(api.positions.positionSettings.setChangeThresholds);
  const setClubColours = useMutation(api.football.clubs.clubKits.set);
  const setClubPoints = useMutation(api.football.competitionTable.clubPointsOverrides.set);
  const setAvailability = useMutation(api.availability.availability.set);
  const savePlatformSettings = useMutation(api.admin.platformSettings.save);
  const saveBookingLimits = useMutation(api.admin.bookingLimits.save);
  const moveMatch = useMutation(api.gameweeks.matchMoves.move);
  const setMatchStat = useMutation(api.admin.matchStatEdits.setStat);
  const clearMatchStat = useMutation(api.admin.matchStatEdits.clearStat);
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
      approvePlayer: (code) => refusalOf(() => approvePlayer({ code }), "Approving a player", changeFailedWords),
      approveClub: (clubCode) => refusalOf(() => approveClub({ clubCode }), "Approving a club", changeFailedWords),
      setPosition: (code, position) => refusalOf(() => setPosition({ code, position }), "Setting a position", changeFailedWords),
      removePosition: (code, position) => refusalOf(() => removePosition({ code, position }), "Removing a position", changeFailedWords),
      setUnplacedArea: (code, area) => refusalOf(() => setUnplacedArea({ code, area }), "Setting a player's area", changeFailedWords),
      setApproveMode: (approveMode) => refusalOf(() => setApproveMode({ approveMode }), "Changing the approve mode", changeFailedWords),
      setChangeThresholds: (thresholds) => refusalOf(() => setChangeThresholds(thresholds), "Changing the thresholds", changeFailedWords),
      setClubColours: (code, colours) => refusalOf(() => setClubColours({ code, ...colours }), "Setting a club's colours", changeFailedWords),
      useClubPoints,
      setClubPoints: (clubCode, points) => refusalOf(() => setClubPoints({ clubCode, points }), "Setting a club's points", changeFailedWords),
      setAvailability: (code, availability, sidelineKind) => refusalOf(() => setAvailability({ code, availability, sidelineKind }), "Setting a player's availability", changeFailedWords),
      savePlatformSettings: (settings) => refusalOf(() => savePlatformSettings(settings), "Saving the site's settings", changeFailedWords),
      useBookingLimits,
      saveBookingLimits: (competition, limits) => refusalOf(() => saveBookingLimits({ competition, limits: [...limits] }), "Saving the booking limits", changeFailedWords),
      moveMatch: (fixtureCode, gameweek) => answerOf(() => moveMatch({ fixtureCode, gameweek }), "Moving a match", changeFailedWords),
      moveLocks: (fixtureCode, gameweek) => answerOf(() => convex.query(api.gameweeks.matchMoves.moveLocks, { fixtureCode, gameweek }), "Reading what a move locks", changeFailedWords),
      setMatchStat: (fixtureCode, playerCode, stat, value) => refusalOf(() => setMatchStat({ fixtureCode, playerCode, stat, value }), "Setting a match stat", changeFailedWords),
      clearMatchStat: (fixtureCode, playerCode, stat) => refusalOf(() => clearMatchStat({ fixtureCode, playerCode, stat }), "Clearing a match stat", changeFailedWords),
      moveGoal: (fixtureCode, eventId, playerCode) => refusalOf(() => moveGoal({ fixtureCode, eventId, playerCode }), "Giving a goal to another man", changeFailedWords),
      makeOwnGoal: (fixtureCode, eventId, playerCode) => refusalOf(() => makeOwnGoal({ fixtureCode, eventId, playerCode }), "Making a goal an own goal", changeFailedWords),
      giveGoalBack: (fixtureCode, eventId) => refusalOf(() => giveGoalBack({ fixtureCode, eventId }), "Giving a goal back", changeFailedWords),
      tickWinningGoal: (fixtureCode, eventId) => refusalOf(() => tickWinningGoal({ fixtureCode, eventId }), "Ticking the winning goal", changeFailedWords),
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
      setApproveMode,
      setChangeThresholds,
      setClubColours,
      setClubPoints,
      setAvailability,
      savePlatformSettings,
      saveBookingLimits,
      moveMatch,
      setMatchStat,
      clearMatchStat,
      moveGoal,
      makeOwnGoal,
      giveGoalBack,
      tickWinningGoal,
    ],
  );
}
