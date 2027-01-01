import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { AREAS } from "../../convex/lineup/pitch";
import { gameModeOf } from "../../convex/rules/gameMode";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { LINE_NAMES } from "../../convex/shared/lineNames";
import { COMMISSIONER_PATH, TABLE_PATH } from "../frame/menu";
import { BackToLeagues } from "../leagues/LeagueLinks";
import { Loading, PAGE_STACK, PageSection, Panel, PanelNote } from "../ui/Panel";
import { PlateTabs } from "../ui/PlateTabs";
import { ReadOnlyContext } from "../ui/readOnly";
import { SectionTabButtons } from "../ui/SectionTabs";
import { useSettingsEdits } from "./settingsEdits";
import { useLastLoaded } from "../shared/useLastLoaded";
import { SaveBar } from "../rules/SaveBar";
import { BoxRefusalContext } from "../rules/blank";
import { DraftPanel } from "./DraftPanel";
import { DraftWidget, GameweeksWidget, InReviewWidget, PresetsWidget, RoundTwoWidget } from "./SettingsWidgets";
import { FixturesPanels } from "./FixturesPanel";
import { LeagueTab, useLeagueDraft } from "./LeaguePanel";
import type { LeagueSettingsSeam, SettingsView } from "./seam";
import { SquadPanel } from "./SquadPanel";
import { TeamOrderPanel } from "./TeamOrderPanel";
import { TradesPanel } from "./TradesPanel";
import { runTwice, WaiversPanel } from "./WaiversPanel";
import type { WaiverOrderType } from "../../convex/rules/leagueRulesShape";
import { RunsPanel, WaiverOrderPanel } from "../myTeam/claims/WaiverOrderPanel";
import { EveryTeamTable } from "../myTeam/claims/EveryTeamTable";
import type { WaiversView } from "../myTeam/claims/seam";
import { CLAIMS_TITLE, everyTeamClaimsLoadingWords, noClaimsWords, teamsWithoutClaimsWords, waiverOrderLoadingWords } from "../myTeam/claims/words";
import {
  swapMatchupsWords,
  blankAreaMinimumWords,
  blankClubMaximumWords,
  blankDeadlineWords,
  blankFewestLineWords,
  blankFewestStartingWords,
  blankGamesWords,
  blankMissedPicksWords,
  blankMostLineWords,
  blankMostStartingWords,
  blankPickClockWords,
  blankSquadMaximumWords,
  blankTradeDeadlineWords,
  loadingWords,
  RULES_TABS,
  type RulesTab,
  runTwiceWords,
  draftStartSavedWords,
  RULES_TITLE,
  SETTINGS_TABS,
  settingsTabsLabel,
  settingsTabWords,
  type SettingsTab,
} from "./words";

/** League settings (Craig, 22 Oct 2026), edited by a league's commissioners and the admin in the
 *  Commissioner section, and read on the league's Rules by everyone in it, with nothing to save and
 *  no trades in review (S03.12): the rules
 *  that build the league, apart from players' points, saved from the next gameweek with a letter
 *  to the league, a tab each on the title plate (docs/design/approved/settings/; #1034): the
 *  format, the deadline, double gameweeks and the table's tie-breaks (spec/03), the round robin's
 *  two (spec/09), the squad's make-up and each area's limits on the pitch (spec/03; #341, S03.10), how the draft runs and when
 *  it starts (spec/04; #1087, #1476), how waivers run, beside the waiver order (spec/08; #1200),
 *  how trades do (spec/08; #383), and the commissioner's draft order, which saves at once. The way
 *  back to Your leagues sits beside the league's name (#2348).
 *  `inSection` under the Commissioner section's title plate, which holds the section's tabs, so its own are
 *  a row of their own, its Edit › opens the section's Gameweeks, and the League tab, last, holds
 *  most teams and who runs it, with `foot` (Delete league) on its right alone
 *  (docs/design/approved/settings/1440-league.png; Craig, 24 Dec 2026, on #1975).
 *  `scoring`, handed in by the Rules route alone, is the Table page's Scoring panels for a classic
 *  league or not, on a Scoring tab last in the row, which reads nothing until it is open (S12.77). */
export function SettingsPage({
  league,
  seam,
  inCurrentLeague,
  inSection = false,
  foot,
  scoring,
}: {
  league: LeagueSummary;
  seam: LeagueSettingsSeam;
  inCurrentLeague: boolean;
  inSection?: boolean;
  foot?: ReactNode;
  scoring?: (classic: boolean) => ReactNode;
}) {
  // The settings are asked again each minute (liveSettings.ts), and the next minute's load mustn't
  // unmount the editor and throw its unsaved edits away; another league's loads afresh.
  const view = useLastLoaded(seam.useSettings(league.leagueId), league.leagueId);
  // The page opens on the tab its link names: the draft room's "Change the start" the Draft tab
  // (SETTINGS_DRAFT_HASH; #1476), a rule change's letter the tab it changed (#3798).
  const hash = useRouterState({ select: (state) => state.location.hash });
  // Edited in the Commissioner section alone; anywhere else it is the league's Rules, read-only for
  // everyone (S03.12; #3209).
  const editable = inSection && league.powers.runs;
  const shownTabs: readonly RulesTab[] = editable ? SETTINGS_TABS : RULES_TABS.filter((shown) => scoring !== undefined || shown !== "scoring");
  const [tab, choose] = useState<RulesTab>(shownTabs.find((shown) => shown === hash) ?? "fixtures");
  const tabs = { label: settingsTabsLabel, tabs: shownTabs, words: settingsTabWords, chosen: tab, choose };
  const body =
    view === undefined ? (
      <Loading>{loadingWords}</Loading>
    ) : tab === "scoring" ? (
      // A classic league's settings alone hold limits by line (leagueSettingsPart.ts).
      scoring?.(view.part.lineLimits !== undefined)
    ) : (
      <Editor
        league={league}
        seam={seam}
        view={view}
        tab={tab}
        choose={choose}
        inCurrentLeague={inCurrentLeague}
        editable={editable}
        foot={foot}
      />
    );
  // The way to the Table page, whose matchups the commissioner swaps there (spec/01 S01.15), beside
  // the tabs while Matchups is open (Craig, 1 Jan 2027).
  const swapLink = tab === "fixtures" && editable && inCurrentLeague && view !== undefined && gameModeOf(view.part).hasMatchups && (
    <Link to={TABLE_PATH} className="ml-auto inline-flex min-h-tap items-center px-3 lg:min-h-0">
      {swapMatchupsWords}
    </Link>
  );
  if (inSection) {
    return (
      <div className={PAGE_STACK}>
        <SectionTabButtons {...tabs} aside={swapLink} />
        {body}
      </div>
    );
  }
  const aside = (
    <span className="flex items-center gap-4 self-center">
      <span className="text-soft">{league.name}</span>
      <BackToLeagues className="lg:min-h-0" />
    </span>
  );
  return (
    <PageSection title={RULES_TITLE} tabs={<PlateTabs {...tabs} />} aside={aside} className={PAGE_STACK}>
      {body}
    </PageSection>
  );
}

/** The chosen tab's settings, its panels on the left and what they lead to on the right (the
 *  approved pictures), and the bar that saves them the last row of each tab but Draft order, whose
 *  moves save at once; the right-hand widgets are SettingsWidgets.tsx's. Edits are kept as the tabs switch, and one Save sends them all
 *  (rulesEdits.ts says how the draft follows the latest settings, and what a save over someone
 *  else's does). A save refused for a box left without a number says so beside that box, the
 *  cursor in it. */
function Editor({
  league,
  seam,
  view,
  tab,
  choose,
  inCurrentLeague,
  editable,
  foot,
}: {
  league: LeagueSummary;
  seam: LeagueSettingsSeam;
  view: SettingsView;
  tab: SettingsTab;
  choose: (tab: SettingsTab) => void;
  inCurrentLeague: boolean;
  editable: boolean;
  foot: ReactNode;
}) {
  const { rulesEdits, start, edits, forDraft, formatFrom, savedFromWords, savedHere } = useSettingsEdits(league.leagueId, seam, view, blankRefusal, tab);
  const { draft, edit } = rulesEdits;
  const leagueDraft = useLeagueDraft();
  // The League tab saves through its own changes, and lays out its own two columns (LeaguePanel.tsx);
  // its draft is held here too, so it is kept as the tabs switch (#4168).
  if (tab === "league") return <LeagueTab league={league} seam={seam} draft={leagueDraft} foot={foot} />;
  const bar = editable && (
    <SaveBar
      draft={edits}
      notSaved
      forDraft={forDraft}
      formatFrom={formatFrom}
      savedWords={savedFromWords}
      savedNote={savedHere && start.saved && edits.unchanged ? draftStartSavedWords : null}
    />
  );
  return (
    <div ref={rulesEdits.area} className="grid items-start gap-2 lg:grid-cols-table">
      <div className={`${PAGE_STACK} min-w-0`}>
        {/* On the Rules each setting is plain words where its control would be (S03.12, S03.18). */}
        <ReadOnlyContext value={!editable}>
          <BoxRefusalContext value={rulesEdits.boxRefusal}>
            {tab === "fixtures" && (
              <FixturesPanels
                league={league}
                seam={seam}
                draft={draft}
                edit={edit}
                bar={bar}
              />
            )}
            {tab === "squad" && <SquadPanel draft={draft} edit={edit} bar={bar} />}
            {tab === "draft" && <DraftPanel leagueId={league.leagueId} seam={seam} draft={draft.draft} edit={(draftRules) => edit({ ...draft, draft: draftRules })} start={start} bar={bar} />}
            {tab === "waivers" && <WaiversPanel waivers={draft.waivers} edit={(waivers) => edit({ ...draft, waivers })} bar={bar} />}
            {tab === "trades" && <TradesPanel trades={draft.trades} seasonGameweeks={view.seasonGameweeks} edit={(trades) => edit({ ...draft, trades })} bar={bar} />}
            {tab === "draftOrder" && <TeamOrderPanel leagueId={league.leagueId} seam={seam} editable={editable} />}
          </BoxRefusalContext>
        </ReadOnlyContext>
      </div>
      <div className={PAGE_STACK}>
        {tab === "fixtures" && <GameweeksWidget leagueId={league.leagueId} seam={seam} editable={editable} editPath={COMMISSIONER_PATH} />}
        {tab === "squad" && view.part.lineLimits === undefined && <PresetsWidget presetNames={view.presetNames} />}
        {tab === "trades" && editable && <InReviewWidget leagueId={league.leagueId} seam={seam} inCurrentLeague={inCurrentLeague} />}
        {tab === "draftOrder" && <RoundTwoWidget leagueId={league.leagueId} seam={seam} />}
        {tab === "draft" && <DraftWidget leagueId={league.leagueId} seam={seam} inCurrentLeague={inCurrentLeague} openDraftOrder={() => choose("draftOrder")} />}
        {tab === "waivers" && <WaiverOrderBeside league={league} seam={seam} type={draft.waivers.order === view.part.waivers.order ? undefined : draft.waivers.order} />}
      </div>
    </div>
  );
}

/** The league's waiver order and its next runs, the order's type and note the one in force, or a
 *  change of `type` not yet saved, previewed: a saved change counts from the next deadline, so
 *  until then the panel names the type the order is run on, as Claims does (S03.11; Craig, 2 Dec
 *  2026, on #2770). A
 *  commissioner with no team, and so no Transactions tab, sees every team's pending claims with
 *  them (Craig, 11 Nov 2026, on #1487). */
function WaiverOrderBeside({ league, seam, type }: { league: LeagueSummary; seam: LeagueSettingsSeam; type: WaiverOrderType | undefined }) {
  const waivers = seam.useWaivers(league.leagueId);
  if (waivers === undefined) return <Loading>{waiverOrderLoadingWords}</Loading>;
  if (waivers === null) return null;
  return (
    <>
      {league.teamName === null && league.powers.runs && <EveryTeamClaims leagueId={league.leagueId} seam={seam} waivers={waivers} />}
      <WaiverOrderPanel waivers={waivers} type={type} />
      <RunsPanel waivers={waivers} />
    </>
  );
}

/** Every team's pending claims, read-only, team by team in the waiver order (EveryTeamTable.tsx). */
function EveryTeamClaims({ leagueId, seam, waivers }: { leagueId: LeagueSummary["leagueId"]; seam: LeagueSettingsSeam; waivers: WaiversView }) {
  const claims = seam.usePendingClaims(leagueId);
  if (claims === undefined) return <Loading>{everyTeamClaimsLoadingWords}</Loading>;
  const withoutClaims = waivers.teams.length - new Set(claims.map(({ teamId }) => teamId)).size;
  return (
    <Panel title={CLAIMS_TITLE} aside={<span className="text-soft">{teamsWithoutClaimsWords(withoutClaims)}</span>}>
      {claims.length === 0 ? <PanelNote>{noClaimsWords}</PanelNote> : <EveryTeamTable claims={claims} waivers={waivers} />}
    </Panel>
  );
}

/** Why settings with a box left without a number aren't sent: the server would refuse them as data
 *  of the wrong shape, never with a reason the commissioner can act on. */
function blankRefusal(settings: LeagueSettings): string | null {
  if (Number.isNaN(settings.gamesPerGameweek)) return blankGamesWords;
  if (Number.isNaN(settings.deadline.minutesBeforeFirstKickoff)) return blankDeadlineWords;
  if (Number.isNaN(settings.squadMaximum)) return blankSquadMaximumWords;
  // Row by row, as the Squad tab's table shows its boxes: a classic league's positions, else the areas.
  const { lineLimits } = settings;
  for (const line of lineLimits === undefined ? [] : LINE_NAMES) {
    if (Number.isNaN(lineLimits?.[line].minimum)) return blankFewestLineWords(line);
    if (Number.isNaN(lineLimits?.[line].maximum)) return blankMostLineWords(line);
  }
  for (const area of lineLimits === undefined ? AREAS : []) {
    if (Number.isNaN(settings.minimumByArea?.[area])) return blankAreaMinimumWords(area);
    if (Number.isNaN(settings.areaLimits[area].minimum)) return blankFewestStartingWords(area);
    if (Number.isNaN(settings.areaLimits[area].maximum)) return blankMostStartingWords(area);
  }
  if (Number.isNaN(settings.maxPerClub)) return blankClubMaximumWords;
  if (Number.isNaN(settings.draft.pickSeconds)) return blankPickClockWords;
  if (Number.isNaN(settings.draft.timeoutsBeforeAutoPick)) return blankMissedPicksWords;
  if (Number.isNaN(settings.trades.deadline)) return blankTradeDeadlineWords;
  if (runTwice(settings.waivers.runs)) return runTwiceWords;
  return null;
}
