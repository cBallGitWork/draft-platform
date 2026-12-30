// The seam for League settings: what the screen reads of a league's settings and asks of them.
// Convex fills it in live (liveSettings.ts); the preview and the tests hand the screen their own.

import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueGameweek } from "../../convex/gameweeks/leagueGameweeks";
import type { ScoringStartView } from "../../convex/gameweeks/scoringStart";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import type { SavedFrom } from "../../convex/rules/formatLock";
import type { DeadlineRule } from "../../convex/gameweeks/deadline";
import type { Revision, RulesView } from "../rules/rulesEdits";
import type { Change } from "../shared/refusal";
import type { ClaimsSeam } from "../myTeam/claims/seam";
import type { TradeInReview } from "../../convex/trades/reviewScreen";

/** The settings, how many gameweeks the season has, the latest a trade deadline can be, the
 *  league's formation presets by name, which the screen shows but doesn't edit, and the parts of
 *  the rules a change counts for the league's draft at once (`draftPartsAt`; #4450), and the
 *  gameweek its first rules are from (`signingsWaitFor`; #4646). Live, the gameweek a change takes
 *  effect from under a deadline being typed, and the earliest a format change counts from (#4637);
 *  without them, as in the preview, `changesFrom` stands for both. */
export type SettingsView = RulesView<LeagueSettings> & {
  seasonGameweeks: number;
  presetNames: string[];
  draftParts: string[];
  firstRulesFrom: number;
  changesFromUnder?: (deadline: DeadlineRule) => number;
  formatFrom?: number;
};

export type LeagueSettingsSeam = {
  /** Live (a hook): undefined while it loads. */
  useSettings(leagueId: Id<"leagues">): SettingsView | undefined;
  /** Saves the settings, edited from the rules `revision` names: resolves with the gameweek they
   *  take effect from, and a format change's own where earlier, or the words saying why not. It
   *  never rejects. */
  save(leagueId: Id<"leagues">, settings: LeagueSettings, revision: Revision): Promise<SavedFrom | string>;
  /** Live (a hook): the draft order and whether the draft has started; undefined while it loads. */
  useTeamOrder(leagueId: Id<"leagues">): TeamOrder | undefined;
  /** Saves the commissioner's draft order: resolves with null once saved, or the words saying why
   *  not. It never rejects. */
  saveTeamOrder(leagueId: Id<"leagues">, teamIds: Id<"teams">[]): Change;
  /** Draws the draft order at random from the league's teams now and saves it: resolves with null
   *  once saved, or the words saying why not. It never rejects. */
  drawTeamOrder(leagueId: Id<"leagues">): Change;
  /** Marks a team with no manager "I'll pick for this one", or with `marked` false takes it off
   *  (spec/04): resolves with null once saved, or the words saying why not. It never rejects. */
  markForCommissioner(leagueId: Id<"leagues">, teamId: Id<"teams">, marked: boolean): Change;
  /** Live (a hook): the league's scoring start and its ticked gameweeks; undefined while it loads. */
  useScoringStart(leagueId: Id<"leagues">): ScoringStartView | undefined;
  /** Sets the gameweek scoring starts in: resolves with null once saved, or the words saying why
   *  not. It never rejects. */
  setScoringStart(leagueId: Id<"leagues">, gameweek: number): Change;
  /** Live (a hook): the league's gameweeks, ticked or not, with their deadlines, for the Gameweeks
   *  widget; undefined while they load. */
  useGameweeks(leagueId: Id<"leagues">): readonly LeagueGameweek[] | undefined;
  /** Live (a hook): the draft's start date, whether it has started, its rounds and its teams;
   *  undefined while it loads. */
  useDraftStart(leagueId: Id<"leagues">): DraftStart | undefined;
  /** Sets the date the draft starts, or with null clears it, so it waits for the commissioner to
   *  press start; `from` is the date it was typed over: resolves with null once saved; with the
   *  date as it now stands, `setNow`, when someone has changed it since, and nothing is saved; or
   *  with the words saying why not. It never rejects. */
  setDraftStart(leagueId: Id<"leagues">, startsAt: number | null, from: number | null): Promise<{ setNow: number | null } | string | null>;
  /** Live (a hook): whether the league has said "We're not drafting", and whether its button shows,
   *  every squad filled and no draft started (S04.54); undefined while it loads. */
  useNotDrafting(leagueId: Id<"leagues">): NotDrafting | undefined;
  /** Presses "We're not drafting" (S04.54): resolves with null once done, or the words saying why
   *  not. It never rejects. */
  markNotDrafting(leagueId: Id<"leagues">): Change;
  /** The waiver order and the runs, as My team's Transactions tab reads them (#1200). */
  useWaivers: ClaimsSeam["useWaivers"];
  /** Every team's pending claims, as My team's Transactions tab reads them, for a commissioner
   *  with no team and so no Transactions tab (#1487). */
  usePendingClaims: ClaimsSeam["usePendingClaims"];
  /** Live (a hook): every trade in review in the league, the soonest to end first, for the In
   *  review widget; undefined while they load. */
  useTradesInReview(leagueId: Id<"leagues">): readonly TradeInReview[] | undefined;
  /** Live (a hook): who runs the league and its managers in the order they joined, for the League
   *  tab; undefined while it loads. */
  useRunners(leagueId: Id<"leagues">): Runners | undefined;
  /** Sets the most teams the league takes, at once: resolves with null once saved, or the words
   *  saying why not. It never rejects. */
  setMaxTeams(leagueId: Id<"leagues">, maxTeams: number): Change;
  /** Names the co-commissioner by email, or with null removes him, at once: resolves with null once
   *  saved, or the words saying why not. It never rejects. */
  nameCoCommissioner(leagueId: Id<"leagues">, email: string | null): Change;
  /** Hands the league to a new commissioner by email (S01.5): resolves with null once handed on, or
   *  the words saying why not. It never rejects. */
  nameCommissioner(leagueId: Id<"leagues">, email: string): Change;
  /** Hands a league with no commissioner to whoever runs it next until its draft (S01.11): resolves
   *  with null once handed on, or the words saying why not. It never rejects. */
  handOnSetUp(leagueId: Id<"leagues">, email: string): Change;
  /** The co-commissioner steps down, and the league has none (S25.10): resolves with null once done,
   *  or the words saying why not. It never rejects. */
  stepDownAsCoCommissioner(leagueId: Id<"leagues">): Change;
};

/** Who runs the league (convex/leagues/leagueRunners.ts). */
export type Runners = FunctionReturnType<typeof api.leagues.leagueRunners.runners>;

/** A team in the draft order (convex/draft/draftOrder.ts): whether the commissioner picks for it,
 *  or null for a team with a manager, which he can't mark. */
export type TeamInOrder = { teamId: Id<"teams">; name: string; commissionerPicks: boolean | null };

/** The draft order, first pick first, whether the draft has started, which fixes it, and whether
 *  it is over. */
type TeamOrder = { teams: TeamInOrder[]; started: boolean; over: boolean };

/** The draft's start date (null: none, so it waits for the commissioner to press start),
 *  whether it has started, which ends the date's use, and whether it is over
 *  (convex/draft/draftStart.ts); its rounds (null: the league has no squad size limit) and how
 *  many teams it has. */
export type DraftStart = { startsAt: number | null; started: boolean; over: boolean; rounds: number | null; teams: number };

/** Whether the league has said "We're not drafting", and whether its button shows (S04.54;
 *  convex/draft/notDrafting.ts). */
export type NotDrafting = FunctionReturnType<typeof api.draft.notDrafting.ofLeague>;
