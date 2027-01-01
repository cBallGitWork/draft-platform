// The draft room in the preview (src/app/preview.ts): the approved picture's live draft, ten teams
// over twenty rounds, the reader's Saka Potatoes on the clock at round 4, pick 3, with 48 seconds
// left of 90; `?draft=before` shows it before the start and `?draft=slow` on an 8-hour clock, as their pictures do,
// `?draft=emailsOff` the slow one with its up-next emails off for the day (S11.3), `?draft=midSeason`
// the live one 11 gameweeks into a season, with both seasons' points (S04.58),
// `?autoPick=` each auto-pick state (previewLists.ts, PREVIEW_AUTO_PICKS), and `?queue=taken` the
// queue with B. Fernandes drafted and Kudus gone, under the men still to be had (#5030).

import type { Id } from "../../convex/_generated/dataModel";
import { snakeOrder } from "../../convex/draft/snakeOrder";
import type { Position } from "../../convex/positions/positionTables";
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../../convex/shared/time";
import { ARSENAL, CHELSEA, LIVERPOOL, previewListedPlayer, previewPlayersListOf } from "../scouting/preview";
import { previewByHand, previewDone, previewPositions } from "../shared/preview";
import { askedAutoPick, previewLists, previewListsPlayers, setPreviewPlayers, usePreviewAutoPick } from "./previewLists";
import type { HisFlag } from "../shared/words";
import type { BoardPick, CommissionerChanges, DraftBoard, DraftChanges, DraftLists, DraftSeam, DraftState, GreyedPlayer, RoomFigures } from "./seam";

const NAMES = ["Kroos Control", "Rovers XI", "Bale Out", "Pep Talk", "Klopp Shop", "Havertz Rent", "Xhaka Laka", "Saka Potatoes", "Show Me Your Moyes", "Dirty Dozen"];
/** Each team's manager's display name, under its name on the board (spec/25 S25.12). */
const MANAGERS = ["kroosy", "rovers", "baleout", "pep", "klopper", "kai", "granit", "manager", "moyesy", "dozen"];
const order = NAMES.map((name, index) => ({ teamId: `preview-draft-team-${index + 1}` as Id<"teams">, name, managerName: MANAGERS[index] }));
const YOURS = order[7].teamId;
const ROUNDS = 20;

/** The first 32 picks, in pick order: who, from where, playing where. Each is named in full, as
 *  Sportmonks names him, so the board shows his first initial and surname as it would a real draft's (#4684, S04.57). */
const TAKEN: readonly [string, string, Position][] = [
  ["Erling Haaland", "MCI", "ST"], ["Mohamed Salah", "LIV", "W"], ["Cole Palmer", "CHE", "CAM"], ["Alexander Isak", "LIV", "ST"], ["Bukayo Saka", "ARS", "W"],
  ["Ollie Watkins", "AVL", "ST"], ["Chris Wood", "NFO", "ST"], ["Bryan Mbeumo", "MUN", "W"], ["Antoine Semenyo", "BOU", "W"], ["Gabriel", "ARS", "CB"],
  ["Florian Wirtz", "LIV", "CAM"], ["Eberechi Eze", "ARS", "CAM"], ["Declan Rice", "ARS", "CDM"], ["Robert Sánchez", "CHE", "GK"], ["David Raya", "ARS", "GK"],
  ["Joško Gvardiol", "MCI", "CB"], ["Virgil van Dijk", "LIV", "CB"], ["Justin Kluivert", "BOU", "CAM"], ["Matheus Cunha", "MUN", "W"], ["Pedro Porro", "TOT", "FB"],
  ["Moisés Caicedo", "CHE", "CDM"], ["Hugo Ekitiké", "LIV", "ST"], ["Phil Foden", "MCI", "CAM"], ["Daniel Muñoz", "CRY", "FB"], ["João Pedro", "CHE", "ST"],
  ["Jordan Pickford", "EVE", "GK"], ["Jean-Philippe Mateta", "CRY", "ST"], ["William Saliba", "ARS", "CB"], ["Morgan Rogers", "AVL", "W"], ["Jarrod Bowen", "WHU", "W"],
  ["Ismaïla Sarr", "CRY", "W"], ["Dominic Calvert-Lewin", "LEE", "ST"],
];

const snake = snakeOrder(order, ROUNDS);
/** After missed picks, Saka Potatoes' 2.03 and 3.08 were made for it, as the auto-pick picture has them. */
const MISSED = new Set([13, 28]);
const picksOf = (missedPicks: boolean): BoardPick[] =>
  TAKEN.map(([name, clubShortName, position], index) => ({
    pick: index + 1,
    teamId: snake[index].teamId,
    auto: missedPicks && MISSED.has(index + 1),
    player: { code: 9000 + index, name, clubShortName, position: previewPositions([position])[0]! },
  }));
const picks = picksOf(false);
const picksAfterMissed = picksOf(true);
/** The board's picks, with the missed ones when `?autoPick=` asks for them: read on use, never at
 *  import, as tests import this with no `window`. */
const boardPicks = () => (["missed", "atOnce"].includes(askedAutoPick()) ? picksAfterMissed : picks);

/** When the room's live draft started: now, so its clock runs. It is its own league's, never the
 *  Pro League's, which drafted before its season (src/shared/previewDraw.ts). */
const startedAt = Date.now();
const live: Extract<DraftState, { status: "live" }> = {
  status: "live",
  startedAt,
  rounds: ROUNDS,
  order,
  picksMade: picks.length,
  ownPickBy: null,
  onTheClock: { pick: 33, round: 4, teamId: YOURS, name: NAMES[7] },
  clock: { startsAt: startedAt - 42 * SECOND_MS, endsAt: startedAt + 48 * SECOND_MS, pausedAt: undefined },
};

/** The slow draft's: 8 hours a pick, 5h 12m of them left. */
const SLOW_PICK_SECONDS = (8 * HOUR_MS) / SECOND_MS;
const slowEndsAt = startedAt + 5 * HOUR_MS + 12 * MINUTE_MS;
const slowStartsAt = slowEndsAt - 8 * HOUR_MS;
const slow: DraftState = { ...live, clock: { startsAt: slowStartsAt, endsAt: slowEndsAt, pausedAt: undefined } };
/** The slow draft once the day's emails have run out, its up-next emails off until the midnight
 *  UTC after now (S11.3). */
const slowEmailsOff: DraftState = { ...slow, emailsBackAt: (Math.floor(startedAt / DAY_MS) + 1) * DAY_MS };

/** Before the start: the order drawn and no picks yet, starting in four days and six hours. */
const before: DraftState = { status: "waiting", startsAt: startedAt + 4 * DAY_MS + 6 * HOUR_MS, rounds: ROUNDS, order };
/** A league that said "We're not drafting" (`?byhand=done`): its draft never starts, and its room is out of the menu (S04.68). */
const notDrafting = () => previewByHand?.notDrafting === true;
const noDraft: DraftState = { status: "waiting", startsAt: null, rounds: ROUNDS, order, notDrafting: true };

/** What Saka Potatoes still needs, as the pictures have it (S04.48). */
const STILL_NEED: DraftBoard["stillNeed"] = [
  { area: "goalkeeper", count: 2 },
  { area: "defence", count: 3 },
  { area: "midfield", count: 1 },
  { area: "attack", count: 2 },
];
/** What his eleven lacks, and the minimums it leaves over (S04.82). */
const STILL_NEED_FOR_ELEVEN: DraftBoard["stillNeedForEleven"] = [
  { position: "GK", count: 1 },
  { position: "CB", count: 2 },
  { position: "CM", count: 1 },
  { position: "ST", count: 1 },
];
const STILL_NEED_BEYOND_ELEVEN: DraftBoard["stillNeedBeyondEleven"] = [
  { area: "goalkeeper", count: 1 },
  { area: "defence", count: 1 },
  { area: "attack", count: 1 },
];

/** One pick traded before the draft (#1096): Bale Out's round-5 pick, held by Rovers XI. */
const TRADED = [{ round: 5, teamId: order[2].teamId, ownerId: order[1].teamId }];

/** The state `?draft=` asks for: before the start, a slow draft, or one with its emails off for the
 *  day (`emailsOff`), else live. */
const asked = () => new URLSearchParams(window.location.search).get("draft");
const isBefore = () => asked() === "before" || notDrafting();
const isEmailsOff = () => asked() === "emailsOff";
const isSlow = () => asked() === "slow" || isEmailsOff();
const LIVE_PICK_SECONDS = 90;
const pickSeconds = () => (isSlow() ? SLOW_PICK_SECONDS : LIVE_PICK_SECONDS);
/** `?queue=taken`: B. Fernandes drafted by Kroos Control and Kudus gone from the Premier League. */
const isQueueTaken = () => new URLSearchParams(window.location.search).get("queue") === "taken";
const TAKEN_FROM_QUEUE: ReadonlyMap<number, Partial<DraftLists["queue"][number]>> = new Map([
  [8101, { ownerTeamName: NAMES[0] }],
  [8103, { gone: true }],
]);
const usePreviewLists: DraftSeam["useLists"] = (leagueId) => {
  const lists = previewLists.useLists(leagueId);
  if (!lists || !isQueueTaken()) return lists;
  return { ...lists, queue: lists.queue.map((player) => ({ ...player, ...TAKEN_FROM_QUEUE.get(player.code) })) };
};

/** The reader's auto-pick: no timeouts yet before the start. */
function useYourAutoPick() {
  const autoPick = usePreviewAutoPick();
  return isBefore() ? { ...autoPick, timeouts: 0 } : autoPick;
}

/** The room's own seven, by Scouting's preview codes: the draft is its own moment, before the Pro
 *  League's season (#2450), so Saka Potatoes holds only Saka. */
const UNDRAFTED = [
  previewListedPlayer(1, "Saka", "Bukayo Saka", ARSENAL, ["W"], "Saka Potatoes"),
  previewListedPlayer(2, "Rice", "Declan Rice", ARSENAL, ["CDM", "CM"]),
  previewListedPlayer(3, "Raya", "David Raya Martín", ARSENAL, ["GK"]),
  previewListedPlayer(4, "Palmer", "Cole Palmer", CHELSEA, ["CAM", "W"], "Kroos Control"),
  previewListedPlayer(5, "James", "Reece James", CHELSEA, ["FB", "WB"]),
  previewListedPlayer(6, "Salah", "Mohamed Salah", LIVERPOOL, ["W", "ST"]),
  previewListedPlayer(7, "Van Dijk", "Virgil van Dijk", LIVERPOOL, ["CB"]),
];

/** The room's players: its seven and the ones its queue and do-not-draft list start with, so every
 *  player on a list is in the list (#1969). His panel's Add to queue finds any of them. */
const ROOM_PLAYERS = [
  ...UNDRAFTED,
  ...previewListsPlayers.map(({ code, name, fullName, club, ownPosition }) => previewListedPlayer(code, name, fullName, club, [ownPosition])),
];
setPreviewPlayers(ROOM_PLAYERS);

/** The preview changes nothing, and says nothing went wrong. */
const done = previewDone;
const COMMISSIONER_CHANGES: CommissionerChanges = { start: done, pause: done, resume: done, undo: done, setPickTime: done, markForCommissioner: done, putOnAutoPick: done, pickFor: done };

const GREYED: readonly GreyedPlayer[] = [
  { code: 2, reason: "clubFull" },
  { code: 3, reason: "clubFull" },
];
/** James is out, and Pope and Senesi of the queue doubtful, as the pictures have the last two. */
const FLAGS: ReadonlyMap<number, HisFlag> = new Map([
  [5, { availability: "out", availabilityReason: "Knee Injury" }],
  [8105, { availability: "doubtful", availabilityReason: null }],
  [8106, { availability: "doubtful", availabilityReason: null }],
]);
/** The preview's pick is made at once, and changes nothing. */
const PREVIEW_CHANGES: DraftChanges = { makePick: done, undoMyPick: done };

/** Scouting's preview players' figures, by code: rank, 25/26's points, and MP, G, A and CS. */
const FIGURES: readonly [number, number, number | null, number, number, number, number][] = [
  [1, 5, 212, 38, 12, 9, 0],
  [2, 31, 164, 36, 4, 6, 0],
  [3, 40, 123, 32, 0, 0, 13],
  [4, 2, 245, 37, 15, 10, 0],
  [5, 47, 112, 29, 1, 3, 9],
  [6, 1, 265, 38, 22, 12, 0],
  [7, 35, 131, 35, 2, 3, 12],
];
const NO_OVERVIEW = { appearances: 0, goals: 0, assists: 0, cleanSheets: 0 };
const figures: RoomFigures = {
  players: [
    ...FIGURES.map(([code, rank, lastSeasonPoints, appearances, goals, assists, cleanSheets]) => ({
      code,
      rank,
      lastSeasonPoints,
      overview: { appearances, goals, assists, cleanSheets },
      lastSeasonGames: appearances,
    })),
    // The lists' players, ranked after the seven and unpriced: each has a position, so the list
    // shows him (S04.34).
    ...previewListsPlayers.map(({ code }, index) => ({ code, rank: Math.max(...FIGURES.map(([, rank]) => rank)) + index + 1, lastSeasonPoints: null, overview: NO_OVERVIEW, lastSeasonGames: 0 })),
  ],
  lastSeason: 2025,
  thisSeason: null,
  statsSeason: 2025,
};

/** `?draft=midSeason`: the room 11 gameweeks into 26/27, as its mid-season picture is (S04.58). By
 *  code: 26/27's points, and MP, G, A and CS. */
const THIS_SEASON: ReadonlyMap<number, readonly [number, number, number, number, number]> = new Map([
  [1, [38, 10, 2, 1, 0]],
  [2, [52, 11, 3, 4, 0]],
  [3, [40, 11, 0, 0, 5]],
  [4, [58, 11, 7, 0, 0]],
  [5, [28, 8, 0, 1, 3]],
  [6, [61, 11, 6, 5, 0]],
  [7, [36, 10, 0, 1, 4]],
]);
const midSeasonFigures: RoomFigures = {
  ...figures,
  players: figures.players.map((figure) => {
    const [, appearances, goals, assists, cleanSheets] = THIS_SEASON.get(figure.code) ?? [null, 0, 0, 0, 0];
    return { ...figure, overview: { appearances, goals, assists, cleanSheets } };
  }),
  thisSeason: 2026,
  statsSeason: 2026,
};
const isMidSeason = () => asked() === "midSeason";
const listOf = previewPlayersListOf(ROOM_PLAYERS);
const midSeasonListOf = previewPlayersListOf(ROOM_PLAYERS, (code) => THIS_SEASON.get(code)?.[0] ?? null);

export const previewDraft: DraftSeam = {
  useDraft: () => (notDrafting() ? noDraft : isBefore() ? before : isEmailsOff() ? slowEmailsOff : isSlow() ? slow : live),
  useBoard: () => ({
    picks: isBefore() ? [] : boardPicks(),
    yourTeamId: YOURS,
    pickSeconds: pickSeconds(),
    yourAutoPick: useYourAutoPick(),
    tradedPicks: TRADED,
    maxPerClub: 2,
    lastPickAt: isBefore() ? null : isSlow() ? slowStartsAt : live.clock.startsAt,
    stillNeed: isBefore() ? [] : STILL_NEED,
    stillNeedForEleven: isBefore() ? [] : STILL_NEED_FOR_ELEVEN,
    stillNeedBeyondEleven: isBefore() ? [] : STILL_NEED_BEYOND_ELEVEN,
  }),
  useInMenu: () => !notDrafting(),
  // The room's players; Saka Potatoes is at its Arsenal maximum, so Rice and Raya are greyed.
  usePlayersList: (...list) => (isMidSeason() ? midSeasonListOf : listOf)(...list),
  useGreyedOut: () => (isBefore() ? [] : GREYED),
  useFigures: () => (isMidSeason() ? midSeasonFigures : figures),
  useFlags: () => FLAGS,
  useDraftChanges: () => PREVIEW_CHANGES,
  ...previewLists,
  useLists: usePreviewLists,
  // The commissioner panel, for the preview's commissioner session: Dirty Dozen has no manager.
  useCommissioner: () => ({ pickSeconds: pickSeconds(), unmanaged: [{ teamId: order[9].teamId, name: NAMES[9], marked: false }], onAutoPick: [] }),
  // Saka Potatoes is on the clock, so Pick for is greyed by its Arsenal maximum too.
  useGreyedOnTheClock: () => (isBefore() ? [] : GREYED),
  useCommissionerChanges: () => COMMISSIONER_CHANGES,
};
