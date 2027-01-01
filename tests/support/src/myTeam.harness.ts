// My team's tabs' tests' fake seam (shell.harness.tsx hands it to the app).

import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { vi } from "vitest";
import type { OwnTeamRoom } from "../../../convex/joining/joinRequests";
import type { AutoTeamChanges, LastGameweek, MyAutoTeam, MyTeamSeam, OtherSquad, SquadNumberChanges, TeamFixtures, TeamSettings, TeamSettingsChanges, TeamSquad, TeamTransactions } from "../../../src/myTeam/seam";
import { idOf } from "../../../src/table/drawnTable";
import type { LeagueTable } from "../../../src/table/seam";
import { serverStore } from "./serverStore";
import { fakeTactics, type TacticsData } from "./tactics.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "./teams.harness";
import type { LatestMail } from "../../../src/myTeam/squad/seam";
import type { ClaimChanges, PendingClaim, WaiversView } from "../../../src/myTeam/claims/seam";

/** What the fake server holds: the team's fixtures, null for a league with no rules, its
 *  transactions and squad, and its tactics (tactics.harness.ts), or nothing yet while they load. A
 *  team with no games, transactions or players by default. */
/** The fake server's team for the manager, as src/table/drawnTable.ts names Team 1's. */
export const MY_TEAM_ID = idOf(MY_TEAM_NAME);

export type MyTeamData = TacticsData & {
  fixtures?: TeamFixtures;
  transactions?: TeamTransactions;
  squad?: TeamSquad;
  /** Another team's squad, read-only, whichever team is asked for. */
  otherSquad?: OtherSquad;
  /** The league's table and fixtures, which the header band reads; null for a league with no rules. */
  leagueTable?: LeagueTable;
  /** What setting a squad number answers: null once made, or the words why not. */
  numberAnswer?: string | null;
  /** The newest letters for the Squad tab's Mail widget, and the unread count. */
  mail?: LatestMail;
  /** The pending claims the caller sees, and the league's waiver order, runs and window (#1200). */
  claims?: PendingClaim[];
  waivers?: WaiversView;
  /** What each change to a claim answers: null once made, or the words why not. */
  claimAnswer?: string | null;
  /** The months the manager's team was Manager of the Month in: none by default. */
  awards?: string[];
  /** Any picked player's last gameweek, for his panel's Last GW block: none begun by default. */
  lastGameweek?: LastGameweek;
  /** The team's auto team: off by default, with no gameweek to end after unless named. */
  autoTeam?: Omit<MyAutoTeam, "teamId" | "endGameweeks"> & { endGameweeks?: number[] };
  /** What switching it answers: null once made, or the words why not. */
  autoTeamAnswer?: string | null;
  /** The team's name and colours for the Settings tab: Team 1 on random red and white by default. */
  teamSettings?: Partial<TeamSettings>;
  /** What renaming it or setting its colours answers: null once made, or the words why not. */
  settingsAnswer?: string | null;
  /** Whether the commissioner, running no team, can make one (S13.23): yes by default. */
  ownTeamRoom?: OwnTeamRoom;
  /** What making it answers: null once made, or the words why not. */
  makeOwnTeamAnswer?: string | null;
  loading?: boolean;
  /** His squad's figures alone are still loading (S12.112). */
  squadLoading?: boolean;
};

/** A league's waivers with nobody's claims open to doubt: drafted, out of the lock, no runs. */
export const NO_WAIVERS: WaiversView = { type: "reverseStandings", teams: [], drafted: true, runs: [], locked: false, windowOpen: false, windowShuts: null, resetsAfter: null, tableAfter: null, delayed: false };

/** Mail with no letters, none unread and nothing needing the manager (My team's and Home's). */
export const NO_MAIL: LatestMail = { letters: [], unread: 0, unreadLetters: [], needsYou: [], cameToNothing: [] };

export function fakeMyTeam({
  fixtures = { teamId: MY_TEAM_ID, teamName: MY_TEAM_NAME, format: "headToHead", games: [], unscored: [] },
  transactions = { transactions: [], players: [], cut: false },
  squad = { teamName: MY_TEAM_NAME, lastGameweek: null, players: [], unheld: [], squadMaximum: null, scheduleGameweeks: [], limits: [], mode: gameModeOf(FIRST_RULES) },
  otherSquad = { teamName: THEIR_TEAM_NAME, colours: [], players: [], awards: [] },
  awards = [],
  lastGameweek = { kind: "notBegun" },
  numberAnswer = null,
  mail = NO_MAIL,
  leagueTable = undefined,
  claims = [],
  waivers = NO_WAIVERS,
  claimAnswer = null,
  autoTeam = { on: false, endsAfter: null },
  autoTeamAnswer = null,
  teamSettings = {},
  settingsAnswer = null,
  ownTeamRoom = { noRoom: null },
  makeOwnTeamAnswer = null,
  loading = false,
  squadLoading = false,
  ...tactics
}: MyTeamData = {}) {
  const settings: TeamSettings = { teamId: MY_TEAM_ID, name: MY_TEAM_NAME, colours: ["red", "white"], coloursChosen: false, others: [{ name: THEIR_TEAM_NAME, colours: ["navy", "white"] }], ...teamSettings };
  const settingsChanges = {
    rename: vi.fn<TeamSettingsChanges["rename"]>(async () => settingsAnswer),
    setColours: vi.fn<TeamSettingsChanges["setColours"]>(async () => settingsAnswer),
  };
  const makeOwnTeam = vi.fn<ReturnType<MyTeamSeam["useMakeOwnTeam"]>>(async () => makeOwnTeamAnswer);
  const numbers = { set: vi.fn<SquadNumberChanges["set"]>(async () => numberAnswer) };
  const autoTeamChanges = { set: vi.fn<AutoTeamChanges["set"]>(async () => autoTeamAnswer) };
  const claimChanges = {
    rank: vi.fn<ClaimChanges["rank"]>(async () => claimAnswer),
    withdraw: vi.fn<ClaimChanges["withdraw"]>(async () => claimAnswer),
    changeDrop: vi.fn<ClaimChanges["changeDrop"]>(async () => claimAnswer),
  };
  const heldSquad = serverStore(squad);
  const heldSettings = serverStore(settings);
  return {
    ...fakeTactics(tactics, loading),
    useTeamFixtures: vi.fn<MyTeamSeam["useTeamFixtures"]>(() => (loading ? undefined : fixtures)),
    useTeamTransactions: vi.fn<MyTeamSeam["useTeamTransactions"]>(() => (loading ? undefined : transactions)),
    useOtherSquad: vi.fn<MyTeamSeam["useOtherSquad"]>(() => (loading ? undefined : otherSquad)),
    useLastGameweek: vi.fn<MyTeamSeam["useLastGameweek"]>((_leagueId, playerCode) => (loading || playerCode === null ? undefined : lastGameweek)),
    useTeamSquad: vi.fn<MyTeamSeam["useTeamSquad"]>(() => heldSquad.use((held) => (loading || squadLoading ? undefined : held))),
    /** The squad the server holds from now on. */
    serverHoldsSquad: heldSquad.set,
    useSquadNumbers: () => numbers,
    useLatestMail: vi.fn<MyTeamSeam["useLatestMail"]>(() => (loading ? undefined : mail)),
    useLeagueTable: vi.fn<MyTeamSeam["useLeagueTable"]>(() => (loading ? undefined : leagueTable)),
    usePendingClaims: vi.fn<MyTeamSeam["usePendingClaims"]>(() => (loading ? undefined : claims)),
    useWaivers: vi.fn<MyTeamSeam["useWaivers"]>(() => (loading ? undefined : waivers)),
    useClaimChanges: () => claimChanges,
    claimChanges,
    useMyAwards: vi.fn<MyTeamSeam["useMyAwards"]>(() => (loading ? undefined : awards)),
    useMyAutoTeam: vi.fn<MyTeamSeam["useMyAutoTeam"]>(() => (loading ? undefined : { teamId: MY_TEAM_ID, endGameweeks: [], ...autoTeam })),
    useAutoTeamChanges: () => autoTeamChanges,
    autoTeamChanges,
    useTeamSettings: vi.fn<MyTeamSeam["useTeamSettings"]>(() => heldSettings.use((held) => (loading ? undefined : held))),
    useOtherTeamSettings: vi.fn<MyTeamSeam["useOtherTeamSettings"]>(() => heldSettings.use((held) => (loading ? undefined : held))),
    /** The name and colours the server holds from now on. */
    serverHoldsSettings: heldSettings.set,
    useTeamSettingsChanges: () => settingsChanges,
    settingsChanges,
    useOwnTeamRoom: vi.fn<MyTeamSeam["useOwnTeamRoom"]>(() => (loading ? undefined : ownTeamRoom)),
    useMakeOwnTeam: () => makeOwnTeam,
    makeOwnTeam,
  };
}
