import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { changesFromAt, changesFromUnder, formatChangesFromAt } from "../../convex/gameweeks/nextGameweek";
import type { DeadlineRule } from "../../convex/gameweeks/deadline";
import { answerOf, refusalOf } from "../shared/refusal";
import { useMinute } from "../shared/useMinute";
import type { LeagueSettingsSeam } from "./seam";
import { liveClaims } from "../myTeam/claims/liveClaims";
import {
  coCommissionerFailedWords,
  draftStartFailedWords,
  maxTeamsFailedWords,
  saveFailedWords,
  scoringStartFailedWords,
  teamOrderFailedWords,
} from "./words";
import { handOnFailedWords } from "./handOn/words";
import { stepDownFailedWords } from "./stepDown/words";
import { notDraftingFailedWords } from "./notDrafting/words";

/** The settings, read with no minute, so they are asked again only when they change; the gameweek a
 *  change takes effect from is judged here at the minute, so it moves on at a deadline (#2008),
 *  under the saved deadline or one being typed, and a format change's earliest likewise (#4637). */
const useSettings: LeagueSettingsSeam["useSettings"] = (leagueId) => {
  const held = useQuery(api.rules.leagueSettings.settings, { leagueId });
  const minute = useMinute();
  return useMemo(() => {
    if (held === undefined) return undefined;
    const times = held.changesFrom;
    return {
      ...held,
      changesFrom: changesFromAt(times, minute),
      changesFromUnder: (deadline: DeadlineRule) => changesFromAt(changesFromUnder(times, deadline), minute),
      formatFrom: formatChangesFromAt(times, minute),
    };
  }, [held, minute]);
};

const useTeamOrder: LeagueSettingsSeam["useTeamOrder"] = (leagueId) => useQuery(api.draft.draftOrder.teamOrder, { leagueId });

const useScoringStart: LeagueSettingsSeam["useScoringStart"] = (leagueId) => useQuery(api.gameweeks.scoringStart.ofLeague, { leagueId });

const useGameweeks: LeagueSettingsSeam["useGameweeks"] = (leagueId) => useQuery(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });

const useTradesInReview: LeagueSettingsSeam["useTradesInReview"] = (leagueId) => useQuery(api.trades.reviewScreen.inLeague, { leagueId });

const useRunners: LeagueSettingsSeam["useRunners"] = (leagueId) => useQuery(api.leagues.leagueRunners.runners, { leagueId });

const useNotDrafting: LeagueSettingsSeam["useNotDrafting"] = (leagueId) => useQuery(api.draft.notDrafting.ofLeague, { leagueId });

/** The draft's date while it waits; one under way or over has started, and it is over only past its
 *  last 10 seconds ("ending" is still running). Its rounds and teams either way. */
const useDraftStart: LeagueSettingsSeam["useDraftStart"] = (leagueId) => {
  const draft = useQuery(api.draft.draftStart.ofLeague, { leagueId });
  if (draft === undefined) return undefined;
  const size = { rounds: draft.rounds, teams: draft.order.length };
  return draft.status === "waiting"
    ? { startsAt: draft.startsAt, started: false, over: false, ...size }
    : { startsAt: null, started: true, over: draft.status === "over", ...size };
};

/** League settings' seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/rules/, convex/draft/); any other failure is logged and said plainly. */
export function useLiveLeagueSettings(): LeagueSettingsSeam {
  const changeSettings = useMutation(api.rules.leagueSettings.changeSettings);
  const setTeamOrder = useMutation(api.draft.draftOrder.setTeamOrder);
  const drawTeamOrder = useMutation(api.draft.draftOrder.drawTeamOrder);
  const mark = useMutation(api.draft.draftCommissioner.markForCommissioner);
  const setScoringStart = useMutation(api.gameweeks.scoringStart.setScoringStart);
  const setStart = useMutation(api.draft.draftStart.setStart);
  const markNotDrafting = useMutation(api.draft.notDrafting.markNotDrafting);
  const setMaxTeams = useMutation(api.leagues.leagues.setMaxTeams);
  const nameCoCommissioner = useMutation(api.leagues.leagues.nameCoCommissioner);
  const nameCommissioner = useMutation(api.leagues.leagues.nameCommissioner);
  const handOnSetUp = useMutation(api.leagues.leagues.handOnSetUp);
  const stepDown = useMutation(api.leagues.leagues.stepDownAsCoCommissioner);
  return useMemo(
    () => ({
      useSettings,
      save: (leagueId, settings, revision) => answerOf(() => changeSettings({ leagueId, settings, revision }), "Saving the league settings", saveFailedWords),
      useTeamOrder,
      saveTeamOrder: (leagueId, teamIds) => refusalOf(() => setTeamOrder({ leagueId, teamIds }), "Saving the draft order", teamOrderFailedWords),
      drawTeamOrder: (leagueId) => refusalOf(() => drawTeamOrder({ leagueId }), "Drawing the draft order", teamOrderFailedWords),
      markForCommissioner: (leagueId, teamId, marked) =>
        refusalOf(() => mark({ leagueId, teamId, marked }), "Marking a team to pick for", teamOrderFailedWords),
      useScoringStart,
      useGameweeks,
      setScoringStart: (leagueId, gameweek) =>
        refusalOf(() => setScoringStart({ leagueId, gameweek }), "Setting the scoring start", scoringStartFailedWords),
      useDraftStart,
      setDraftStart: (leagueId, startsAt, from) => answerOf(() => setStart({ leagueId, startsAt, from }), "Setting the draft's start", draftStartFailedWords),
      useNotDrafting,
      markNotDrafting: (leagueId) => refusalOf(() => markNotDrafting({ leagueId }), "Saying the league isn't drafting", notDraftingFailedWords),
      useWaivers: liveClaims.useWaivers,
      usePendingClaims: liveClaims.usePendingClaims,
      useTradesInReview,
      useRunners,
      setMaxTeams: (leagueId, maxTeams) => refusalOf(() => setMaxTeams({ leagueId, maxTeams }), "Setting the most teams", maxTeamsFailedWords),
      nameCoCommissioner: (leagueId, email) =>
        refusalOf(() => nameCoCommissioner({ leagueId, email }), "Naming the co-commissioner", coCommissionerFailedWords),
      nameCommissioner: (leagueId, email) => refusalOf(() => nameCommissioner({ leagueId, email }), "Handing the league on", handOnFailedWords),
      handOnSetUp: (leagueId, email) => refusalOf(() => handOnSetUp({ leagueId, email }), "Handing the league on", handOnFailedWords),
      stepDownAsCoCommissioner: (leagueId) => refusalOf(() => stepDown({ leagueId }), "Stepping down", stepDownFailedWords),
    }),
    [changeSettings, setTeamOrder, drawTeamOrder, mark, setScoringStart, setStart, markNotDrafting, setMaxTeams, nameCoCommissioner, nameCommissioner, handOnSetUp, stepDown],
  );
}
