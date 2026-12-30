import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { liveScouting, useFlags } from "../scouting/liveScouting";
import { refusalOf } from "../shared/refusal";
import { changeFailedWords as commissionerFailedWords } from "../shared/words";
import type { CommissionerChanges, DraftChanges, DraftListChanges, DraftSeam } from "./seam";
import { listChangeFailedWords, pickFailedWords, undoFailedWords } from "./words";
import { useAddShortlist } from "./liveAddShortlist";

/** The draft room seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/draft/); any other failure is logged and said plainly. */
export const liveDraft: DraftSeam = {
  usePlayersList: liveScouting.usePlayersList,
  useFlags,
  useDraft: (leagueId) => useQuery(api.draft.draftStart.ofLeague, { leagueId }),
  useBoard: (leagueId) => useQuery(api.draft.draftBoard.ofLeague, { leagueId }),
  useInMenu: (leagueId) => useQuery(api.draft.draftBoard.inMenu, { leagueId }),
  useGreyedOut: (leagueId) => useQuery(api.draft.draftPlayers.greyedOut, { leagueId }),
  useFigures: (leagueId) => useQuery(api.draft.draftPlayers.figures, { leagueId }),
  useLists: (leagueId) => useQuery(api.draft.draftLists.mine, { leagueId }),
  useDraftChanges: () => {
    const makePick = useMutation(api.draft.draftPicks.makePick);
    const undoMyPick = useMutation(api.draft.pickWindow.undoMyPick);
    return useMemo<DraftChanges>(
      () => ({
        makePick: (leagueId, pick, playerCode) => refusalOf(() => makePick({ leagueId, pick, playerCode }),"Making a draft pick", pickFailedWords),
        undoMyPick: (leagueId) => refusalOf(() => undoMyPick({ leagueId }), "Undoing his own draft pick", undoFailedWords),
      }),
      [makePick, undoMyPick],
    );
  },
  useListChanges: () => {
    const add = useMutation(api.draft.draftLists.add);
    const remove = useMutation(api.draft.draftLists.remove);
    const move = useMutation(api.draft.draftLists.move);
    const addShortlist = useAddShortlist();
    const turnOn = useMutation(api.draft.autoPickSwitch.turnOn);
    const takeControlBack = useMutation(api.draft.autoPickSwitch.takeControlBack);
    return useMemo<DraftListChanges>(
      () => ({
        add: (leagueId, playerCode, list) => refusalOf(() => add({ leagueId, playerCode, list }), "Putting a player on a draft list", listChangeFailedWords),
        remove: (leagueId, playerCode, list) => refusalOf(() => remove({ leagueId, playerCode, list }), "Taking a player off a draft list", listChangeFailedWords),
        move: (leagueId, playerCode, place) => refusalOf(() => move({ leagueId, playerCode, place }), "Moving a player in the draft queue", listChangeFailedWords),
        addShortlist,
        turnOnAutoPick: (leagueId) => refusalOf(() => turnOn({ leagueId }), "Turning auto-pick on", listChangeFailedWords),
        takeControlBack: (leagueId) => refusalOf(() => takeControlBack({ leagueId }), "Taking control back from auto-pick", listChangeFailedWords),
      }),
      [add, remove, move, addShortlist, turnOn, takeControlBack],
    );
  },
  useCommissioner: (leagueId) => useQuery(api.draft.draftCommissioner.panel, { leagueId }),
  useGreyedOnTheClock: (leagueId) => useQuery(api.draft.draftPlayers.greyedOnTheClock, { leagueId }),
  useCommissionerChanges: function useCommissionerChanges() {
    const start = useMutation(api.draft.draftStart.start);
    const pause = useMutation(api.draft.draftPause.pause);
    const resume = useMutation(api.draft.draftPause.resume);
    const undo = useMutation(api.draft.draftCommissioner.undoPick);
    const setPickTime = useMutation(api.draft.draftCommissioner.setPickTime);
    const mark = useMutation(api.draft.draftCommissioner.markForCommissioner);
    const putOnAutoPick = useMutation(api.draft.draftCommissioner.putOnAutoPick);
    const pickFor = useMutation(api.draft.draftPicks.pickFor);
    return useMemo<CommissionerChanges>(
      () => ({
        start: (leagueId) => refusalOf(() => start({ leagueId }), "Starting the draft", commissionerFailedWords),
        pause: (leagueId) => refusalOf(() => pause({ leagueId }), "Pausing the draft", commissionerFailedWords),
        resume: (leagueId) => refusalOf(() => resume({ leagueId }), "Resuming the draft", commissionerFailedWords),
        undo: (leagueId, pick) => refusalOf(() => undo({ leagueId, pick }), "Undoing the last pick", commissionerFailedWords),
        setPickTime: (leagueId, pickSeconds) => refusalOf(() => setPickTime({ leagueId, pickSeconds }), "Setting the pick time", commissionerFailedWords),
        markForCommissioner: (leagueId, teamId, marked) => refusalOf(() => mark({ leagueId, teamId, marked }), "Marking a team to pick for", commissionerFailedWords),
        putOnAutoPick: (leagueId, teamId) => refusalOf(() => putOnAutoPick({ leagueId, teamId }), "Putting a team on auto-pick", commissionerFailedWords),
        pickFor: (leagueId, teamId, pick, playerCode) => refusalOf(() => pickFor({ leagueId, teamId, pick, playerCode }), "Picking for the team on the clock", pickFailedWords),
      }),
      [start, pause, resume, undo, setPickTime, mark, putOnAutoPick, pickFor],
    );
  },
};
