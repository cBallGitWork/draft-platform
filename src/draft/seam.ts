// The seam for the draft room (#1098): what the screen reads and asks. Convex fills it in live
// (liveDraft.ts); the preview and the tests hand the screen their own.

import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { BoardPick, DraftBoard } from "../../convex/draft/draftBoard";
import type { CommissionerView } from "../../convex/draft/draftCommissioner";
import type { DraftList } from "../../convex/draft/draftLists";
import type { GreyedPlayer, RoomFigure, RoomFigures } from "../../convex/draft/draftPlayers";
import type { BesideList, ScoutingSeam } from "../scouting/seam";
import type { Change } from "../shared/refusal";

export type { BoardPick, CommissionerView, DraftBoard, GreyedPlayer, RoomFigure, RoomFigures };

/** The league's draft: waiting, live or over (draft/draftStart:ofLeague). */
export type DraftState = FunctionReturnType<typeof api.draft.draftStart.ofLeague>;

/** The finished draft's board, on the Table page's Draft tab (S04.55): the league, each pick's
 *  points that season by pick (null: "–", none held; S04.71), and the panel's aside. */
export type FinishedBoard = { leagueId: string; points: ReadonlyMap<number, number | null>; aside: string };

/** The finished board as the Table page draws it, from the draft room's own reads; the app hands
 *  the Table page the draft room's board (src/routes/frame.tsx). */
export type DrawFinishedBoard = (draft: DraftState, board: DraftBoard, finished: FinishedBoard) => ReactNode;

/** The picks a manager makes on the draft room. */
export type DraftChanges = {
  /** His team takes the player with this code with `pick`, the pick he saw on the clock: refused
   *  once that pick has passed (spec/04, The picks, S04.20). */
  makePick(leagueId: Id<"leagues">, pick: number, playerCode: number): Change;
  /** His team's last pick, which he made himself, taken back in its 10 seconds (#1458). */
  undoMyPick(leagueId: Id<"leagues">): Change;
};

/** The players list is Scouting's (spec/04, The draft room), read the same way. */
export type DraftSeam = Pick<ScoutingSeam, "usePlayersList"> & {
  /** The flag of every man out or doubtful, by his code, live (a hook): none while they load. */
  useFlags(leagueId: Id<"leagues">): BesideList["flags"];
  /** The league's draft, live (a hook): undefined while it loads. */
  useDraft(leagueId: Id<"leagues">): DraftState | undefined;
  /** The board's picks, the reader's team, the pick time and the club maximum, live (a hook):
   *  undefined while they load. */
  useBoard(leagueId: Id<"leagues">): DraftBoard | undefined;
  /** Whether the draft room is in the menu, live (a hook): undefined while it loads. */
  useInMenu(leagueId: Id<"leagues">): boolean | undefined;
  /** The players the reader's team can't take as its next pick, and why, live (a hook): undefined
   *  while they load. */
  useGreyedOut(leagueId: Id<"leagues">): readonly GreyedPlayer[] | undefined;
  /** Every player's place on the site's ranking, last season's points and the overview's stats,
   *  live (a hook): undefined while they load. */
  useFigures(leagueId: Id<"leagues">): RoomFigures | undefined;
  /** The changes the room makes (a hook). */
  useDraftChanges(): DraftChanges;
  /** The reader's own queue and do-not-draft list, live (a hook): undefined while they load, null
   *  for someone who runs no team. */
  useLists(leagueId: Id<"leagues">): DraftLists | null | undefined;
  /** The changes the room's queue, do-not-draft and auto-pick panels make (a hook). */
  useListChanges(): DraftListChanges;
  /** For whoever runs the league only: the commissioner panel's pick time and the teams with no
   *  manager, live (a hook): undefined while they load. */
  useCommissioner(leagueId: Id<"leagues">): CommissionerView | undefined;
  /** For whoever runs the league only: the players the team on the clock can't take as its pick,
   *  and why, live (a hook): undefined while they load. */
  useGreyedOnTheClock(leagueId: Id<"leagues">): readonly GreyedPlayer[] | undefined;
  /** The commissioner's changes to the draft (a hook). */
  useCommissionerChanges(): CommissionerChanges;
};

/** The reader's queue, first choice first, and do-not-draft list (draft/draftLists:mine). */
export type DraftLists = NonNullable<FunctionReturnType<typeof api.draft.draftLists.mine>>;
export type { DraftList };

/** What adding the whole shortlist did (draft/draftLists:addShortlist). */
type ShortlistAdded = FunctionReturnType<typeof api.draft.draftLists.addShortlist>;

export type DraftListChanges = {
  /** Puts a player at the bottom of the queue, or on the do-not-draft list, taking him off the
   *  other; one already on it keeps his place. */
  add(leagueId: Id<"leagues">, playerCode: number, list: DraftList): Change;
  remove(leagueId: Id<"leagues">, playerCode: number, list: DraftList): Change;
  /** Moves a queued player to `place`, 1 the top. */
  move(leagueId: Id<"leagues">, playerCode: number, place: number): Change;
  /** "Add my whole shortlist": what it added, or the words saying why not. */
  addShortlist(leagueId: Id<"leagues">): Promise<ShortlistAdded | string>;
  turnOnAutoPick(leagueId: Id<"leagues">): Change;
  takeControlBack(leagueId: Id<"leagues">): Change;
};

/** The commissioner's changes to the league's draft (spec/04, Starting it and The commissioner;
 *  #1101): each resolves with null once made, or the words saying why not. */
export type CommissionerChanges = {
  start(leagueId: Id<"leagues">): Change;
  pause(leagueId: Id<"leagues">): Change;
  resume(leagueId: Id<"leagues">): Change;
  /** Undoes `pick`, the last pick on the board; refused once it isn't the last. */
  undo(leagueId: Id<"leagues">, pick: number): Change;
  setPickTime(leagueId: Id<"leagues">, pickSeconds: number): Change;
  /** "I'll pick for" a team with no manager, or, with `marked` false, stop. */
  markForCommissioner(leagueId: Id<"leagues">, teamId: Id<"teams">, marked: boolean): Change;
  /** Puts `teamId`, a team with a manager, on auto-pick while the draft runs (S04.45). */
  putOnAutoPick(leagueId: Id<"leagues">, teamId: Id<"teams">): Change;
  /** The team on the clock, managed or not, takes the player with this code, filed as his; refused
   *  once `teamId` or `pick` is no longer on the clock, so it never lands on another turn (#1477). */
  pickFor(leagueId: Id<"leagues">, teamId: Id<"teams">, pick: number, playerCode: number): Change;
};
