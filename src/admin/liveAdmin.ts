import { useMutation, useQuery } from "convex/react";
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

const useSetByHand: AdminSeam["useSetByHand"] = () => useQuery(api.availability.availability.setByHand, {});

const usePlatformSettings: AdminSeam["usePlatformSettings"] = () => useQuery(api.admin.platformSettings.settings, {});

const useGameweeks: AdminSeam["useGameweeks"] = () => useQuery(api.football.plGameweeks.firstKickoffs, {});

const useGameweekMatches: AdminSeam["useGameweekMatches"] = (gameweek) => useQuery(api.gameweeks.matchMoves.gameweekMatches, { gameweek });

const useMatchMoveLog: AdminSeam["useMatchMoveLog"] = () => useQuery(api.gameweeks.matchMoves.log, {});

const useCommissionerAsks: AdminSeam["useCommissionerAsks"] = () => useQuery(api.leagues.commissionerAsks.waiting, {});

const useTestModeOn: AdminSeam["useTestModeOn"] = () => useQuery(api.admin.testMode.isOn, {});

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
  const setClubColours = useMutation(api.football.clubKits.set);
  const setAvailability = useMutation(api.availability.availability.set);
  const savePlatformSettings = useMutation(api.admin.platformSettings.save);
  const moveMatch = useMutation(api.gameweeks.matchMoves.move);
  const approveAsk = useMutation(api.leagues.commissionerAsks.approve);
  const refuseAsk = useMutation(api.leagues.commissionerAsks.refuseAsk);
  const setDeadline = useMutation(api.admin.testMode.setDeadline);
  const nextDeadline = useMutation(api.admin.testMode.nextDeadline);
  const resetLeague = useMutation(api.admin.testMode.resetLeague);
  const nextWaiverRun = useMutation(api.admin.testMode.nextWaiverRun);
  const dubiousGoals = useLiveDubiousGoals();
  const testLeague = useLiveTestLeague();
  const testGameweek = useLiveTestGameweek();
  return useMemo(
    () => ({
      useQueue,
      useTestModeOn,
      useTestLeagues,
      useCommissionerAsks,
      useGameweeks,
      useGameweekMatches,
      useMatchMoveLog,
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
      setAvailability: (code, availability) => refusalOf(() => setAvailability({ code, availability }), "Setting a player's availability", changeFailedWords),
      savePlatformSettings: (settings) => refusalOf(() => savePlatformSettings(settings), "Saving the site's settings", changeFailedWords),
      moveMatch: (fixtureCode, gameweek) => answerOf(() => moveMatch({ fixtureCode, gameweek }), "Moving a match", changeFailedWords),
      approveAsk: (askId) => refusalOf(() => approveAsk({ askId }), "Approving an ask to be commissioner", changeFailedWords),
      refuseAsk: (askId) => refusalOf(() => refuseAsk({ askId }), "Refusing an ask to be commissioner", changeFailedWords),
      setDeadline: (gameweek, deadline) => refusalOf(() => setDeadline({ gameweek, deadline }), "Setting a deadline", changeFailedWords),
      nextDeadline: () => answerOf(() => nextDeadline({}), "Moving on to the next deadline", changeFailedWords),
      resetLeague: (leagueId) => refusalOf(() => resetLeague({ leagueId }), "Resetting a league", changeFailedWords),
      nextWaiverRun: (leagueId) => answerOf(() => nextWaiverRun({ leagueId }), "Settling bids", changeFailedWords),
      dubiousGoals,
      testLeague,
      testGameweek,
    }),
    [
      setDeadline,
      nextDeadline,
      resetLeague,
      nextWaiverRun,
      dubiousGoals,
      testLeague,
      testGameweek,
      approveAsk,
      refuseAsk,
      approvePlayer,
      approveClub,
      setPosition,
      removePosition,
      setUnplacedArea,
      setApproveMode,
      setChangeThresholds,
      setClubColours,
      setAvailability,
      savePlatformSettings,
      moveMatch,
    ],
  );
}
