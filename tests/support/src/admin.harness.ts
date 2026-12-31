// The admin dashboard's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import type {
  AdminSeam,
  AvailabilityRow,
  ClubPoints,
  CompetitionBookingLimits,
  FeedsReport,
  FoundPlayerPositions,
  GameweekMatch,
  MatchMarks,
  MatchMoveLogRow,
  PlatformSettings,
  PlayedMatch,
  PlayerForAdmin,
  PlayerMatchStats,
  PositionsQueue,
  TestLeagues,
} from "../../../src/admin/seam";
import type { DubiousGoal, DubiousGoalsSeam } from "../../../src/admin/dubiousGoalsTab/seam";
import type { BotLeagues, TestLeagueSeam } from "../../../src/admin/testLeague/seam";
import type { TestGameweek, TestGameweekSeam } from "../../../src/admin/testGameweek/seam";
import type { FirstKickoff } from "../../../src/shared/openingGameweek";

/** The run time "Next waiver run" says it used, unless a test says otherwise. */
export const NEXT_WAIVER_RUN = Date.parse("2026-12-16T18:00:00Z");

/** The test league seeded, and the token a bot is signed in with, unless a test says otherwise. */
export const SEEDED_LEAGUE = { leagueId: "test-league" as Id<"leagues">, name: "Test league 23 Dec, 5.05pm" };
export const TEST_TOKEN = "test-token";

/** The gameweek the Matches tab opens on, of a whole season. */
export const OPENING_GAMEWEEK = 14;
export const SEASON_GAMEWEEKS = 38;

/** What the fake server holds: the queue, who a search finds, the feeds page's report
 *  (undefined: still loading), and players' availability: `setByHand` lists those set by hand
 *  (undefined: still loading), and `players` every one the Availability tab can open. */
export type AdminData = {
  queue?: PositionsQueue;
  /** Each Premier League club's points (spec/18 S18.12): none held unless a test says. */
  clubPoints?: readonly ClubPoints[];
  /** A player's panel, by his code: one with nothing held for him unless a test says. */
  panels?: Record<number, Partial<PlayerForAdmin>>;
  found?: readonly FoundPlayerPositions[];
  feeds?: FeedsReport;
  loading?: boolean;
  searching?: boolean;
  setByHand?: readonly AvailabilityRow[];
  players?: readonly AvailabilityRow[];
  /** The site's settings, still on their way while `settingsLoading`. */
  platformSettings?: PlatformSettings;
  settingsLoading?: boolean;
  /** Each competition's booking limits on Settings (S05.60): none unless a test says. */
  bookingLimits?: readonly CompetitionBookingLimits[];
  /** Any gameweek's matches (#1417), and his log of moves (undefined: still loading). */
  gameweekMatches?: readonly GameweekMatch[];
  /** Each gameweek's first kickoff, which the Matches tab opens by: gameweek 14 under way unless a test says. */
  firstKickoffs?: FirstKickoff[];
  moveLog?: { rows: readonly MatchMoveLogRow[]; more: boolean };
  /** The men to look at, for the tab and each match (spec/07 S07.13, S07.17): none unless a test says. */
  matchMarks?: MatchMarks;
  /** Each played match the tab can open, by its code: one not played yet has no goals or men. */
  playedMatches?: Record<number, PlayedMatch>;
  /** Each man's figures the tab can open, by his code (S07.16, S07.17): none held unless a test says. */
  playerMatchStats?: Record<number, PlayerMatchStats>;
  /** Whether test mode is on (spec/20 S20.25): off, as on the live site, unless a test says. */
  testMode?: boolean;
  /** The leagues test mode's reset offers (S20.26): none unless a test says. */
  testLeagues?: TestLeagues;
  /** The leagues with bots in (S20.28): none unless a test says. */
  botLeagues?: BotLeagues;
  /** Keeps the bots still on their way (undefined). */
  botsLoading?: boolean;
  /** The gameweek test mode last played or ended (S20.50): none unless a test says. */
  testGameweek?: TestGameweek;
  /** The goals waiting for the admin (spec/24 S24.19), read afresh each draw, so a test can change them
   *  under an open screen (undefined: still loading): none unless a test says. */
  useDubiousGoals?: () => readonly DubiousGoal[] | undefined;
  /** Whether more goals wait than the list holds. */
  moreDubiousGoals?: boolean;
  /** The draft ranking held (S04.8): none unless a test says. */
  draftRanking?: { ranked: number; uploadedAt: number } | null;
};
export const EMPTY_QUEUE: PositionsQueue = {
  newSignings: [],
  unplaced: [],
  waiting: [],
  flagged: [],
  removed: [],
  clubs: [],
  approveMode: "proposals",
  thresholds: FIRST_THRESHOLDS,
};

/** A match not played yet: no goals, no men. */
const NO_MEN = { marks: { noStats: 0, newer: 0 }, men: [] };
const NOT_PLAYED: PlayedMatch = { state: "provisional", locksAt: null, goals: [], sides: [{ clubCode: 1, name: "Home", ...NO_MEN }, { clubCode: 2, name: "Away", ...NO_MEN }] };

/** A player no feed has named, as his panel holds him. */
const NO_FEED: PlayerForAdmin = { positions: [], proposals: [], removed: [], unknownFormations: [], unknownLabel: null, label: null, unplacedArea: null, wholeName: { feed: false, byHand: null }, starts: [] };

/** Every change succeeds, unless a test says otherwise; a search finds `found` for any text.
 *  `loading` keeps the queue, and `searching` a search, still on their way (undefined). */
export function fakeAdmin({
  queue = EMPTY_QUEUE,
  clubPoints = [],
  found = [],
  panels = {},
  feeds,
  loading = false,
  searching = false,
  setByHand,
  players = setByHand ?? [],
  platformSettings = FIRST_PLATFORM_SETTINGS,
  settingsLoading = false,
  bookingLimits = [],
  gameweekMatches = [],
  firstKickoffs = [{ gameweek: OPENING_GAMEWEEK, firstKickoff: 0 }],
  moveLog,
  matchMarks = { total: { noStats: 0, newer: 0 }, matches: [] },
  playedMatches = {},
  playerMatchStats = {},
  testMode = false,
  testLeagues = { leagues: [], more: false },
  botLeagues = { leagues: [], more: false },
  botsLoading = false,
  testGameweek,
  useDubiousGoals = () => [],
  moreDubiousGoals = false,
  draftRanking = null,
}: AdminData = {}) {
  return {
    useQueue: vi.fn<AdminSeam["useQueue"]>(() => (loading ? undefined : queue)),
    useFoundPlayers: vi.fn<AdminSeam["useFoundPlayers"]>((text) => (searching ? undefined : text.trim() ? found : [])),
    usePlayer: vi.fn<AdminSeam["usePlayer"]>((code) => ({ ...NO_FEED, ...panels[code] })),
    useFeeds: vi.fn<AdminSeam["useFeeds"]>(() => feeds),
    useSetByHand: vi.fn<AdminSeam["useSetByHand"]>(() => setByHand),
    useAvailabilityOf: vi.fn<AdminSeam["useAvailabilityOf"]>((code) => players.find((row) => row.code === code)),
    approvePlayer: vi.fn<AdminSeam["approvePlayer"]>(async () => null),
    approveClub: vi.fn<AdminSeam["approveClub"]>(async () => null),
    setPosition: vi.fn<AdminSeam["setPosition"]>(async () => null),
    removePosition: vi.fn<AdminSeam["removePosition"]>(async () => null),
    setUnplacedArea: vi.fn<AdminSeam["setUnplacedArea"]>(async () => null),
    setNameByHand: vi.fn<AdminSeam["setNameByHand"]>(async () => null),
    setApproveMode: vi.fn<AdminSeam["setApproveMode"]>(async () => null),
    setChangeThresholds: vi.fn<AdminSeam["setChangeThresholds"]>(async () => null),
    setClubColours: vi.fn<AdminSeam["setClubColours"]>(async () => null),
    useClubPoints: vi.fn<AdminSeam["useClubPoints"]>(() => clubPoints),
    setClubPoints: vi.fn<AdminSeam["setClubPoints"]>(async () => null),
    setAvailability: vi.fn<AdminSeam["setAvailability"]>(async () => null),
    usePlatformSettings: vi.fn<AdminSeam["usePlatformSettings"]>(() => (settingsLoading ? undefined : platformSettings)),
    savePlatformSettings: vi.fn<AdminSeam["savePlatformSettings"]>(async () => null),
    useBookingLimits: vi.fn<AdminSeam["useBookingLimits"]>(() => bookingLimits),
    saveBookingLimits: vi.fn<AdminSeam["saveBookingLimits"]>(async () => null),
    useGameweeks: vi.fn<AdminSeam["useGameweeks"]>(() => ({ seasonGameweeks: SEASON_GAMEWEEKS, firstKickoffs })),
    useGameweekMatches: vi.fn<AdminSeam["useGameweekMatches"]>(() => gameweekMatches),
    useMatchMoveLog: vi.fn<AdminSeam["useMatchMoveLog"]>(() => moveLog),
    useMatchMarks: vi.fn<AdminSeam["useMatchMarks"]>(() => matchMarks),
    useMatch: vi.fn<AdminSeam["useMatch"]>((code) => (code === null ? undefined : (playedMatches[code] ?? NOT_PLAYED))),
    usePlayerMatchStats: vi.fn<AdminSeam["usePlayerMatchStats"]>((_fixtureCode, playerCode) => playerMatchStats[playerCode] ?? { locked: false, stats: [] }),
    saveMatchStats: vi.fn<AdminSeam["saveMatchStats"]>(async () => null),
    moveGoal: vi.fn<AdminSeam["moveGoal"]>(async () => null),
    makeOwnGoal: vi.fn<AdminSeam["makeOwnGoal"]>(async () => null),
    giveGoalBack: vi.fn<AdminSeam["giveGoalBack"]>(async () => null),
    tickWinningGoal: vi.fn<AdminSeam["tickWinningGoal"]>(async () => null),
    moveMatch: vi.fn<AdminSeam["moveMatch"]>(async () => ({ warnings: [] })),
    moveLocks: vi.fn<AdminSeam["moveLocks"]>(async () => ({ leagues: [] })),
    useTestModeOn: vi.fn<AdminSeam["useTestModeOn"]>(() => testMode),
    setDeadline: vi.fn<AdminSeam["setDeadline"]>(async () => null),
    /** Moves gameweek 14 on to its deadline, unless a test says otherwise. */
    nextDeadline: vi.fn<AdminSeam["nextDeadline"]>(async () => 14),
    useTestLeagues: vi.fn<AdminSeam["useTestLeagues"]>(() => testLeagues),
    resetLeague: vi.fn<AdminSeam["resetLeague"]>(async () => null),
    /** Runs waivers as at NEXT_WAIVER_RUN, unless a test says otherwise. */
    nextWaiverRun: vi.fn<AdminSeam["nextWaiverRun"]>(async () => NEXT_WAIVER_RUN),
    useDraftRanking: vi.fn<AdminSeam["useDraftRanking"]>(() => draftRanking),
    /** Stores the file with nothing skipped, unless a test says otherwise. */
    uploadRanking: vi.fn<AdminSeam["uploadRanking"]>(async () => ({ ok: true as const, ranked: 1, skipped: [] })),
    playersToRank: vi.fn<AdminSeam["playersToRank"]>(async () => []),
    dubiousGoals: {
      useWaiting: vi.fn<DubiousGoalsSeam["useWaiting"]>(() => {
        const goals = useDubiousGoals();
        return goals && { goals, more: moreDubiousGoals };
      }),
      useWaitingCount: vi.fn<DubiousGoalsSeam["useWaitingCount"]>(() => useDubiousGoals()?.length),
      settle: vi.fn<DubiousGoalsSeam["settle"]>(async () => null),
    },
    testLeague: {
      seed: vi.fn<TestLeagueSeam["seed"]>(async () => SEEDED_LEAGUE),
      useBots: vi.fn<TestLeagueSeam["useBots"]>(() => (botsLoading ? undefined : botLeagues)),
      signInAs: vi.fn<TestLeagueSeam["signInAs"]>(async () => ({ token: TEST_TOKEN })),
    },
    testGameweek: {
      useLatest: vi.fn<TestGameweekSeam["useLatest"]>(() => testGameweek ?? null),
      play: vi.fn<TestGameweekSeam["play"]>(async () => ({ gameweek: 14 })),
      fullTime: vi.fn<TestGameweekSeam["fullTime"]>(async () => ({ gameweek: 14 })),
    },
  };
}
