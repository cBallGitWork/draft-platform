// The draft room's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import type { CommissionerChanges, CommissionerView, DraftBoard, DraftChanges, DraftListChanges, DraftLists, DraftSeam, DraftState, GreyedPlayer, RoomFigures } from "../../../src/draft/seam";
import { ARSENAL } from "../convex/footballRows.harness";
import { fakeScouting, type ScoutingData } from "./scouting.harness";
import { serverStore } from "./serverStore";

/** Three teams in the draft order, Team 2 the reader's. */
export const draftOrder = ["Team 1", "Team 2", "Team 3"].map((name, index) => ({ teamId: `team-${index + 1}` as Id<"teams">, name, managerName: null }));
export const YOUR_TEAM = draftOrder[1].teamId;

/** A draft of three teams over two rounds, waiting for the commissioner to press start. */
export const waitingDraft: DraftState = { status: "waiting", startsAt: null, rounds: 2, order: draftOrder };

/** A live draft of the three teams over `rounds`, `picksMade` made (by default Team 1's first, so
 *  the reader's Team 2 is on the clock), the next on the clock with 48 seconds left of 90, or
 *  paused then. */
export function liveDraft({ picksMade = 1, rounds = 2, paused = false, afterBreak = false } = {}): Extract<DraftState, { status: "live" }> {
  const now = Date.now();
  const round = Math.floor(picksMade / 3) + 1;
  const inRound = picksMade % 3;
  const team = draftOrder[round % 2 === 1 ? inRound : 2 - inRound];
  return {
    status: "live",
    startedAt: now - MINUTE_MS,
    rounds,
    order: draftOrder,
    picksMade,
    ownPickBy: null,
    onTheClock: { pick: picksMade + 1, round, teamId: team.teamId, name: team.name },
    clock: { startsAt: now - 42 * SECOND_MS, endsAt: now + 48 * SECOND_MS, pausedAt: paused ? now : undefined, ...(afterBreak && { afterBreak: true as const }) },
  };
}

/** No picks yet or traded, the reader's team Team 2, 90 seconds a pick, off auto-pick with no
 *  timeouts of 2. */
export const emptyBoard: DraftBoard = { picks: [], yourTeamId: YOUR_TEAM, pickSeconds: 90, yourAutoPick: { on: false, timeouts: 0, limit: 2 }, tradedPicks: [], maxPerClub: null, lastPickAt: null, stillNeed: [], stillNeedForEleven: [] };

/** A player on the reader's queue or do-not-draft list, as the server sends him. */
export const draftListed = (code: number, name: string): DraftLists["queue"][number] => ({
  playerId: code,
  name,
  fullName: name,
  club: ARSENAL,
  ownerTeamName: null,
  gone: false,
  position: "W",
});

/** What the commissioner panel reads: 90 seconds a pick, and Team 3 with no manager. */
export const commissionerView: CommissionerView = { pickSeconds: 90, unmanaged: [{ teamId: draftOrder[2].teamId, name: draftOrder[2].name, marked: false }], onAutoPick: [], onTheClockNeeds: { stillNeed: [], stillNeedForEleven: [] } };

/** What the fake server holds: the draft, its board and whether the room is in the menu (not, unless
 *  a test says, so the other screens' menus stay as they are), or nothing yet while it loads; the
 *  players list's players, those the reader's team can't take, and what a pick answers; the
 *  reader's lists (null for one who runs no team), or else his queue by code from `players`; the
 *  server's refusal of any list or commissioner's change, if it refuses, and what adding the whole
 *  shortlist adds; and the commissioner panel's reads. */
export type DraftData = {
  draft?: DraftState;
  board?: DraftBoard;
  inMenu?: boolean;
  loading?: boolean;
  players?: readonly ListedPlayer[];
  /** The players list's own stats, the stats the site's set scores and the players' season totals,
   *  as Scouting's fake server holds them (none by default). */
  scouting?: Pick<ScoutingData, "ownStats" | "scored" | "totals">;
  greyed?: readonly GreyedPlayer[];
  figures?: RoomFigures;
  /** Every man out or doubtful, by his code. */
  flags?: ReturnType<DraftSeam["useFlags"]>;
  /** The reader's queue, by code, first choice first, when `lists` isn't given. */
  queue?: readonly number[];
  pickAnswer?: string | null;
  lists?: DraftLists | null;
  refusal?: string;
  shortlistAdded?: { added: number; leftOut: number };
  commissioner?: CommissionerView;
  /** Those the team on the clock can't take, which the commissioner's Pick for is greyed by. */
  greyedOnTheClock?: readonly GreyedPlayer[];
};

/** No player ranked, priced or counted. */
export const noFigures: RoomFigures = { players: [], lastSeason: null, thisSeason: null, statsSeason: null };

/** Each of `players` level on the ranking, so the list falls back to names, unpriced and with no
 *  stats: every one has a position, so the list shows him (S04.34). */
const blankFigures = (players: readonly ListedPlayer[]): RoomFigures => ({
  ...noFigures,
  players: players.map(({ playerId }) => ({ playerId, rank: 1, lastSeasonPoints: null, overview: { appearances: 0, goals: 0, assists: 0, cleanSheets: 0 }, lastSeasonGames: null })),
});

export function fakeDraft({
  draft = waitingDraft,
  board = emptyBoard,
  inMenu = false,
  loading = false,
  players = [],
  scouting = {},
  greyed = [],
  figures = blankFigures(players),
  flags = new Map(),
  queue = [],
  pickAnswer = null,
  lists,
  refusal,
  shortlistAdded = { added: 0, leftOut: 0 },
  commissioner = commissionerView,
  greyedOnTheClock = [],
}: DraftData = {}) {
  const held = serverStore(draft);
  const heldBoard = serverStore(board);
  const answer = async () => refusal ?? null;
  const draftChanges = { makePick: vi.fn<DraftChanges["makePick"]>(() => Promise.resolve(pickAnswer)), undoMyPick: vi.fn<DraftChanges["undoMyPick"]>(answer) };
  const commissionerChanges = {
    start: vi.fn<CommissionerChanges["start"]>(answer),
    pause: vi.fn<CommissionerChanges["pause"]>(answer),
    resume: vi.fn<CommissionerChanges["resume"]>(answer),
    undo: vi.fn<CommissionerChanges["undo"]>(answer),
    setPickTime: vi.fn<CommissionerChanges["setPickTime"]>(answer),
    markForCommissioner: vi.fn<CommissionerChanges["markForCommissioner"]>(answer),
    putOnAutoPick: vi.fn<CommissionerChanges["putOnAutoPick"]>(answer),
    pickFor: vi.fn<CommissionerChanges["pickFor"]>(answer),
  };
  const changes = { ...draftChanges, ...commissionerChanges };
  const listChanges = {
    add: vi.fn<DraftListChanges["add"]>(answer),
    remove: vi.fn<DraftListChanges["remove"]>(answer),
    move: vi.fn<DraftListChanges["move"]>(answer),
    addShortlist: vi.fn<DraftListChanges["addShortlist"]>(async () => refusal ?? shortlistAdded),
    turnOnAutoPick: vi.fn<DraftListChanges["turnOnAutoPick"]>(answer),
    takeControlBack: vi.fn<DraftListChanges["takeControlBack"]>(answer),
  };
  const yourLists: DraftLists | null =
    lists !== undefined
      ? lists
      : {
          queue: queue.map((code) => {
            const player = players.find((each) => each.playerId === code)!;
            return { ...player, gone: false, position: cardOpensAt(player.positions) };
          }),
          doNotDraft: [],
        };
  const heldLists = serverStore(yourLists);
  return {
    useDraft: vi.fn<DraftSeam["useDraft"]>(() => held.use((now) => (loading ? undefined : now))),
    /** The draft the server holds from now on. */
    serverHolds: held.set,
    useBoard: vi.fn<DraftSeam["useBoard"]>(() => heldBoard.use((now) => (loading ? undefined : now))),
    /** The board the server holds from now on. */
    boardHolds: heldBoard.set,
    useInMenu: vi.fn<DraftSeam["useInMenu"]>(() => inMenu),
    usePlayersList: fakeScouting({ players, ...scouting }).usePlayersList,
    useGreyedOut: vi.fn<DraftSeam["useGreyedOut"]>(() => greyed),
    useFigures: vi.fn<DraftSeam["useFigures"]>(() => figures),
    useFlags: vi.fn<DraftSeam["useFlags"]>(() => flags),
    useLists: vi.fn<DraftSeam["useLists"]>(() => heldLists.use((now) => (loading ? undefined : now))),
    /** The reader's lists the server holds from now on. */
    listsHold: heldLists.set,
    useDraftChanges: () => draftChanges,
    useCommissioner: vi.fn<DraftSeam["useCommissioner"]>(() => commissioner),
    useGreyedOnTheClock: vi.fn<DraftSeam["useGreyedOnTheClock"]>(() => greyedOnTheClock),
    useCommissionerChanges: vi.fn<DraftSeam["useCommissionerChanges"]>(() => commissionerChanges),
    changes,
    useListChanges: () => listChanges,
    listChanges,
  };
}
