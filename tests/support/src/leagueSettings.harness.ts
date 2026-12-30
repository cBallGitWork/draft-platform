// League settings' tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LeagueGameweek } from "../../../convex/gameweeks/leagueGameweeks";
import type { ScoringStartView } from "../../../convex/gameweeks/scoringStart";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf } from "../../../convex/rules/leagueSettingsPart";
import type { DraftStart, LeagueSettingsSeam, NotDrafting, Runners, SettingsView, TeamInOrder } from "../../../src/leagueSettings/seam";
import type { Revision } from "../../../src/rules/rulesEdits";
import { CHANGES_FROM } from "./scoring.harness";
import type { PendingClaim, WaiversView } from "../../../src/myTeam/claims/seam";
import { NO_WAIVERS } from "./myTeam.harness";
import { PL_GAMEWEEKS } from "../convex/footballRows.harness";
import { serverStore } from "./serverStore";
import type { TradeInReview } from "../../../convex/trades/reviewScreen";

/** The rules row the fake server's settings are from. */
export const REVISION = "rules-1" as Revision;

/** Three teams, in the order they joined: the draft order unless a test says. The last has no
 *  manager, and the commissioner doesn't pick for it. */
export const TEAMS_IN_ORDER: TeamInOrder[] = ["Saka Potatoes", "Kroos Control", "Pique Blinders"].map((name, index) => ({
  teamId: `team-${index + 1}` as Id<"teams">,
  name,
  commissionerPicks: index === 2 ? false : null,
}));

/** What the fake server holds: the settings as `view` says, the first rules' by default; `loading`
 *  keeps them on their way (undefined). `teamOrder` is the draft order, TEAMS_IN_ORDER by default; `draftStarted` fixes it. */
export type LeagueSettingsData = {
  /** The settings; the season always has PL_GAMEWEEKS gameweeks, and the presets are the first
   *  rules' unless `presetNames` says; a change counts for the draft at once in no part unless
   *  `draftParts` says (#4450); the first rules are from CHANGES_FROM, so signings take a squad
   *  change at once, unless `firstRulesFrom` says (#4646). */
  view?: Omit<SettingsView, "seasonGameweeks" | "presetNames" | "draftParts" | "firstRulesFrom">;
  presetNames?: string[];
  draftParts?: string[];
  firstRulesFrom?: number;
  /** Every trade in review in the league: none unless a test says. */
  tradesInReview?: TradeInReview[];
  loading?: boolean;
  teamOrder?: TeamInOrder[];
  draftStarted?: boolean;
  /** Every pick made, so the draft is over (and so started): not unless a test says. */
  draftOver?: boolean;
  waivers?: WaiversView;
  /** Every team's pending claims, which a commissioner with no team sees: none by default. */
  claims?: PendingClaim[];
  /** Keeps the claims on their way (undefined). */
  claimsLoading?: boolean;
  /** The scoring start and the ticked gameweeks: none set and none ticked unless a test says. */
  scoringStart?: ScoringStartView;
  /** The draft's start: no date, not started, not over and no rounds (no squad size), with TEAMS_IN_ORDER's teams, unless a test says. */
  draftStart?: Partial<DraftStart>;
  /** "We're not drafting" (S04.54): not pressed, and no button, unless a test says. */
  notDrafting?: NotDrafting;
  /** The league's gameweeks, for the Gameweeks widget: none unless a test says. */
  gameweeks?: LeagueGameweek[];
  /** Who runs the league, for the League tab: RUNNERS unless a test says. */
  runners?: Runners;
};

/** TEAMS_IN_ORDER's two managed teams' managers, in the order they joined. */
export const MANAGERS: Runners["managers"] = [
  { email: "dan@example.com", name: "Dan Whyte", teamId: TEAMS_IN_ORDER[0].teamId, teamName: TEAMS_IN_ORDER[0].name },
  { email: "priya@example.com", name: "Priya Nair", teamId: TEAMS_IN_ORDER[1].teamId, teamName: TEAMS_IN_ORDER[1].name },
];
/** The first manager the commissioner, the second the co-commissioner. */
export const RUNNERS: Runners = { commissioner: MANAGERS[0], coCommissioner: MANAGERS[1], setUpBy: null, managers: MANAGERS };

/** Saving succeeds from CHANGES_FROM, and a draft order at once, unless a test says otherwise. */
export function fakeLeagueSettings({
  view = { part: leagueSettingsOf(FIRST_RULES), revision: REVISION, changesFrom: CHANGES_FROM },
  loading = false,
  teamOrder = TEAMS_IN_ORDER,
  draftStarted = false,
  draftOver = false,
  waivers = NO_WAIVERS,
  claims = [],
  claimsLoading = false,
  scoringStart = { start: null, ticked: [], seasonBegun: false, stillToDraft: false },
  draftStart = {},
  notDrafting = { notDrafting: false, canPress: false },
  gameweeks = [],
  presetNames = FIRST_RULES.presets.map(({ name }) => name),
  draftParts = [],
  firstRulesFrom = CHANGES_FROM,
  tradesInReview = [],
  runners = RUNNERS,
}: LeagueSettingsData = {}) {
  const draft = serverStore<DraftStart>({ startsAt: null, started: false, over: false, rounds: null, teams: TEAMS_IN_ORDER.length, ...draftStart });
  return {
    useSettings: vi.fn<LeagueSettingsSeam["useSettings"]>(() => (loading ? undefined : { ...view, seasonGameweeks: PL_GAMEWEEKS, presetNames, draftParts, firstRulesFrom })),
    save: vi.fn<LeagueSettingsSeam["save"]>(async () => ({ fromGameweek: CHANGES_FROM })),
    useTeamOrder: vi.fn<LeagueSettingsSeam["useTeamOrder"]>(() => ({ teams: teamOrder, started: draftStarted || draftOver, over: draftOver })),
    saveTeamOrder: vi.fn<LeagueSettingsSeam["saveTeamOrder"]>(async () => null),
    drawTeamOrder: vi.fn<LeagueSettingsSeam["drawTeamOrder"]>(async () => null),
    markForCommissioner: vi.fn<LeagueSettingsSeam["markForCommissioner"]>(async () => null),
    useScoringStart: vi.fn<LeagueSettingsSeam["useScoringStart"]>(() => scoringStart),
    setScoringStart: vi.fn<LeagueSettingsSeam["setScoringStart"]>(async () => null),
    useGameweeks: vi.fn<LeagueSettingsSeam["useGameweeks"]>(() => gameweeks),
    useDraftStart: vi.fn<LeagueSettingsSeam["useDraftStart"]>(() => draft.use((held) => held)),
    /** A co-commissioner sets the draft's date, or clears it with null, while the screen is open. */
    showDraftStartsAt: (startsAt: number | null) => draft.set({ ...draft.get(), startsAt }),
    setDraftStart: vi.fn<LeagueSettingsSeam["setDraftStart"]>(async () => null),
    useNotDrafting: vi.fn<LeagueSettingsSeam["useNotDrafting"]>(() => notDrafting),
    markNotDrafting: vi.fn<LeagueSettingsSeam["markNotDrafting"]>(async () => null),
    useWaivers: vi.fn<LeagueSettingsSeam["useWaivers"]>(() => waivers),
    usePendingClaims: vi.fn<LeagueSettingsSeam["usePendingClaims"]>(() => (claimsLoading ? undefined : claims)),
    useTradesInReview: vi.fn<LeagueSettingsSeam["useTradesInReview"]>(() => tradesInReview),
    useRunners: vi.fn<LeagueSettingsSeam["useRunners"]>(() => runners),
    setMaxTeams: vi.fn<LeagueSettingsSeam["setMaxTeams"]>(async () => null),
    nameCoCommissioner: vi.fn<LeagueSettingsSeam["nameCoCommissioner"]>(async () => null),
    nameCommissioner: vi.fn<LeagueSettingsSeam["nameCommissioner"]>(async () => null),
    handOnSetUp: vi.fn<LeagueSettingsSeam["handOnSetUp"]>(async () => null),
    stepDownAsCoCommissioner: vi.fn<LeagueSettingsSeam["stepDownAsCoCommissioner"]>(async () => null),
  };
}
