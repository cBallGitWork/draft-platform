// The draft room's queue, do-not-draft list and auto-pick in the preview (./preview.ts), as the
// approved picture has them: six queued, two not to draft, one timeout of two. A change lasts the
// session, and Scouting's shortlist (../scouting/preview.ts) adds to the same queue.

import { useSyncExternalStore } from "react";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import type { Position } from "../../convex/positions/positionTables";
import type { ListedPlayer } from "../../convex/scouting/playersList";
import { previewClub, previewPositions, previewSaves } from "../shared/preview";
import type { DraftBoard, DraftList, DraftListChanges, DraftLists, DraftSeam } from "./seam";

type Listed = DraftLists["queue"][number];

/** One the lists start with, with his own position whatever his league shows. */
type StartingListed = Listed & { ownPosition: Position };

const listed = (code: number, name: string, fullName: string, playerClub: Listed["club"], position: Position): StartingListed => ({
  playerId: code,
  name,
  fullName,
  club: playerClub,
  ownerTeamName: null,
  gone: false,
  position: previewPositions([position])[0]!,
  ownPosition: position,
});
const NEWCASTLE = previewClub("NEW");

const STARTING_LISTS: Record<DraftList, StartingListed[]> = {
  queue: [
    listed(8101, "B. Fernandes", "Bruno Fernandes", previewClub("MUN"), "CAM"),
    listed(8102, "Mitoma", "Kaoru Mitoma", previewClub("BHA"), "W"),
    listed(8103, "Kudus", "Mohammed Kudus", previewClub("TOT"), "W"),
    listed(8104, "Tonali", "Sandro Tonali", NEWCASTLE, "CDM"),
    listed(8105, "Pope", "Nick Pope", NEWCASTLE, "GK"),
    listed(8106, "Senesi", "Marcos Senesi", previewClub("BOU"), "CB"),
  ],
  doNotDraft: [listed(8107, "Paquetá", "Lucas Paquetá", previewClub("WHU"), "CAM"), listed(8108, "Rodon", "Joe Rodon", previewClub("LEE"), "CB")],
};
let lists: DraftLists = STARTING_LISTS;
/** The players the queue and the do-not-draft list start with: the draft room's players list
 *  holds them too, as a queue holds only players still to draft (#1969). */
export const previewListsPlayers: readonly StartingListed[] = [...STARTING_LISTS.queue, ...STARTING_LISTS.doNotDraft];
type AutoPick = NonNullable<DraftBoard["yourAutoPick"]>;
/** Each auto-pick state `?autoPick=` shows, for the pictures' check (S04.29): put on it by two
 *  missed picks or by the commissioner, his full clock still to come, or his picks made at once,
 *  after missed picks or by his own choice. Off it, one missed pick of two. */
export const PREVIEW_AUTO_PICKS: Readonly<Record<string, AutoPick>> = {
  missed: { on: true, timeouts: 2, limit: 2, fullClock: true },
  commissioner: { on: true, timeouts: 0, limit: 2, fullClock: true },
  atOnce: { on: true, timeouts: 3, limit: 2 },
  chosen: { on: true, timeouts: 1, limit: 2 },
};
/** The `?autoPick=` asked for, if the preview has it. */
export const askedAutoPick = () => new URLSearchParams(window.location.search).get("autoPick") ?? "";
/** Read from the address on first use, never at import: smoke and Convex tests import this with no
 *  `window`. */
let autoPick: AutoPick | undefined;
const currentAutoPick = () => (autoPick ??= PREVIEW_AUTO_PICKS[askedAutoPick()] ?? { on: false, timeouts: 1, limit: 2 });

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const changed = () => {
  for (const listener of listeners) listener();
};

/** Puts `players` at the bottom of the preview's queue, or on its do-not-draft list (by name, as
 *  the server keeps it), taking them off the other; one already on it keeps his place. Returns how
 *  many went in. */
export function listInPreview(players: readonly Listed[], list: DraftList = "queue"): number {
  const adding = players.filter((player) => !lists[list].some((each) => each.playerId === player.playerId));
  const codes = new Set(adding.map(({ playerId }) => playerId));
  const notAdding = ({ playerId }: Listed) => !codes.has(playerId);
  lists =
    list === "queue"
      ? { queue: [...lists.queue, ...adding], doNotDraft: lists.doNotDraft.filter(notAdding) }
      : { queue: lists.queue.filter(notAdding), doNotDraft: [...lists.doNotDraft, ...adding].sort((one, another) => one.name.localeCompare(another.name)) };
  changed();
  return adding.length;
}

/** The preview's auto-pick, live (a hook), for its board. */
export const usePreviewAutoPick = () => useSyncExternalStore(subscribe, currentAutoPick);

const setAutoPick = (on: boolean) => {
  const was = currentAutoPick();
  autoPick = on ? { ...was, on } : { ...was, on, timeouts: 0 };
  changed();
  return Promise.resolve(null);
};

/** A Scouting player as the queue lists him. */
export const listedFromScouting = ({ playerId, name, fullName, club: playerClub, ownerTeamName, positions }: ListedPlayer): Listed => ({
  playerId,
  name,
  fullName,
  club: playerClub,
  ownerTeamName,
  gone: false,
  position: cardOpensAt(positions),
});

/** The players "Add my whole shortlist" adds in the preview, which Scouting's preview sets: its
 *  shortlist's players to begin with. */
let shortlisted: readonly Listed[] = [];
export const setPreviewShortlisted = (players: readonly ListedPlayer[]) => {
  shortlisted = players.filter(({ ownerTeamName }) => ownerTeamName === null).map(listedFromScouting);
};

/** Every player the preview lists, which Scouting's preview sets and the draft room's (./preview.ts)
 *  widens to its lists' players, for his panel's "Add to queue" and "Do not draft". */
let known: readonly ListedPlayer[] = [];
export const setPreviewPlayers = (players: readonly ListedPlayer[]) => {
  known = players;
};

export const addPreviewShortlist: DraftListChanges["addShortlist"] = async () => ({
  added: listInPreview([...shortlisted].sort((one, other) => one.name.localeCompare(other.name))),
  leftOut: 0,
});

const changes: DraftListChanges = {
  add: previewSaves(async (_leagueId: unknown, playerId: number, list: DraftList) => {
    listInPreview([listedFromScouting(known.find(({ playerId: code }) => code === playerId)!)], list);
    return null;
  }),
  remove: previewSaves(async (_leagueId: unknown, playerId: number, list: DraftList) => {
    lists = { ...lists, [list]: lists[list].filter(({ playerId: code }) => code !== playerId) };
    changed();
    return null;
  }),
  move: previewSaves(async (_leagueId: unknown, playerId: number, place: number) => {
    const moving = lists.queue.find(({ playerId: code }) => code === playerId)!;
    const rest = lists.queue.filter((each) => each !== moving);
    lists = { ...lists, queue: [...rest.slice(0, place - 1), moving, ...rest.slice(place - 1)] };
    changed();
    return null;
  }),
  addShortlist: addPreviewShortlist,
  turnOnAutoPick: previewSaves(() => setAutoPick(true)),
  takeControlBack: previewSaves(() => setAutoPick(false)),
};

export const previewLists: Pick<DraftSeam, "useLists" | "useListChanges"> = {
  useLists: () => useSyncExternalStore(subscribe, () => lists),
  useListChanges: () => changes,
};
