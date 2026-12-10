// The admin dashboard's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import type {
  AdminSeam,
  AvailabilityRow,
  FeedsReport,
  FoundPlayerPositions,
  GameweekMatch,
  MatchMoveLogRow,
  PlatformSettings,
  PositionsQueue,
} from "../../../src/admin/seam";
import type { WaitingAsk } from "../../../convex/leagues/commissionerAsks";
import type { Id } from "../../../convex/_generated/dataModel";

/** Test mode's league picker's leagues, by name (#3083). */
export const TEST_LEAGUES = [
  { leagueId: "league-mini-beta" as Id<"leagues">, name: "Mini beta" },
  { leagueId: "league-sunday" as Id<"leagues">, name: "Sunday League" },
] as const;
/** The run time "Next waiver run" says it used, unless a test says otherwise. */
export const NEXT_WAIVER_RUN = Date.parse("2026-12-16T18:00:00Z");

/** What the fake server holds: the queue, who a search finds, the feeds page's report
 *  (undefined: still loading), and players' availability: `setByHand` lists those set by hand
 *  (undefined: still loading), and `players` every one the Availability tab can open. */
export type AdminData = {
  queue?: PositionsQueue;
  found?: readonly FoundPlayerPositions[];
  feeds?: FeedsReport;
  loading?: boolean;
  searching?: boolean;
  setByHand?: readonly AvailabilityRow[];
  players?: readonly AvailabilityRow[];
  /** The site's settings, still on their way while `settingsLoading`. */
  platformSettings?: PlatformSettings;
  settingsLoading?: boolean;
  /** Any gameweek's matches (#1417), and his log of moves (undefined: still loading). */
  gameweekMatches?: readonly GameweekMatch[];
  moveLog?: { rows: readonly MatchMoveLogRow[]; more: boolean };
  /** Managers' asks to be commissioner (spec/01 S01.3). */
  commissionerAsks?: readonly WaitingAsk[];
  /** Whether test mode is on (spec/20 S20.25): off, as on the live site, unless a test says. */
  testMode?: boolean;
};
export const EMPTY_QUEUE: PositionsQueue = {
  newSignings: [],
  waiting: [],
  flagged: [],
  removed: [],
  clubs: [],
  approveMode: "proposals",
  thresholds: FIRST_THRESHOLDS,
};

/** Every change succeeds, unless a test says otherwise; a search finds `found` for any text.
 *  `loading` keeps the queue, and `searching` a search, still on their way (undefined). */
export function fakeAdmin({
  queue = EMPTY_QUEUE,
  found = [],
  feeds,
  loading = false,
  searching = false,
  setByHand,
  players = setByHand ?? [],
  platformSettings = FIRST_PLATFORM_SETTINGS,
  settingsLoading = false,
  gameweekMatches = [],
  moveLog,
  commissionerAsks = [],
  testMode = false,
}: AdminData = {}) {
  return {
    useQueue: vi.fn<AdminSeam["useQueue"]>(() => (loading ? undefined : queue)),
    useFoundPlayers: vi.fn<AdminSeam["useFoundPlayers"]>((text) => (searching ? undefined : text.trim() ? found : [])),
    useFeeds: vi.fn<AdminSeam["useFeeds"]>(() => feeds),
    useSetByHand: vi.fn<AdminSeam["useSetByHand"]>(() => setByHand),
    useAvailabilityOf: vi.fn<AdminSeam["useAvailabilityOf"]>((code) => players.find((row) => row.code === code)),
    approvePlayer: vi.fn<AdminSeam["approvePlayer"]>(async () => null),
    approveClub: vi.fn<AdminSeam["approveClub"]>(async () => null),
    setPosition: vi.fn<AdminSeam["setPosition"]>(async () => null),
    removePosition: vi.fn<AdminSeam["removePosition"]>(async () => null),
    setUnplacedArea: vi.fn<AdminSeam["setUnplacedArea"]>(async () => null),
    setApproveMode: vi.fn<AdminSeam["setApproveMode"]>(async () => null),
    setChangeThresholds: vi.fn<AdminSeam["setChangeThresholds"]>(async () => null),
    setClubColours: vi.fn<AdminSeam["setClubColours"]>(async () => null),
    setAvailability: vi.fn<AdminSeam["setAvailability"]>(async () => null),
    usePlatformSettings: vi.fn<AdminSeam["usePlatformSettings"]>(() => (settingsLoading ? undefined : platformSettings)),
    savePlatformSettings: vi.fn<AdminSeam["savePlatformSettings"]>(async () => null),
    useGameweekMatches: vi.fn<AdminSeam["useGameweekMatches"]>((gameweek) => (gameweek === null ? undefined : gameweekMatches)),
    useMatchMoveLog: vi.fn<AdminSeam["useMatchMoveLog"]>(() => moveLog),
    moveMatch: vi.fn<AdminSeam["moveMatch"]>(async () => ({ warnings: [] })),
    useCommissionerAsks: vi.fn<AdminSeam["useCommissionerAsks"]>(() => ({ asks: commissionerAsks, more: false })),
    approveAsk: vi.fn<AdminSeam["approveAsk"]>(async () => null),
    refuseAsk: vi.fn<AdminSeam["refuseAsk"]>(async () => null),
    useTestModeOn: vi.fn<AdminSeam["useTestModeOn"]>(() => testMode),
    setDeadline: vi.fn<AdminSeam["setDeadline"]>(async () => null),
    /** Moves gameweek 14 on to its deadline, unless a test says otherwise. */
    nextDeadline: vi.fn<AdminSeam["nextDeadline"]>(async () => 14),
    useTestLeagues: vi.fn<AdminSeam["useTestLeagues"]>(() => TEST_LEAGUES),
    /** Runs waivers as at NEXT_WAIVER_RUN, unless a test says otherwise. */
    nextWaiverRun: vi.fn<AdminSeam["nextWaiverRun"]>(async () => NEXT_WAIVER_RUN),
  };
}
