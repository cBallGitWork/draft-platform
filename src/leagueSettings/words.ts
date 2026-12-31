// What League settings says, in one place for Craig to change in the pull request: the page's own
// words here, each tab's in its folder's words.ts, all read through this file. Why the server
// refused a change is in convex/rules/ (`rulesRefusals`, and leagueRulesCheck.ts's reasons), and
// reaches the screen as is.

import type { DraftShare } from "../../convex/rules/leagueSettingsPart";
import { savedFromWords } from "../rules/words";
import { failedWords, inReviewWords, menuWords, stateWords } from "../shared/words";
import { draftTitle } from "./draft/words";
import { teamOrderTitle } from "./draftOrder/words";
import { fixturesTitle } from "./fixtures/words";
import { leagueTitle } from "./league/words";
import { squadTitle } from "./squad/words";
import { tradesTitle } from "./trades/words";
import { waiversTitle } from "./waivers/words";

export * from "./draft/words";
export * from "./draftOrder/words";
export * from "./fixtures/words";
export * from "./league/words";
export * from "./squad/words";
export * from "./trades/words";
export * from "./waivers/words";

export const SETTINGS_TITLE = "League settings";
/** League settings' name in the league's own menu, where every manager reads the rules (S03.12). */
export const RULES_TITLE = "Rules";
export const loadingWords = "Loading the league settings…";

export const savedWords = (gameweek: number, forDraft?: DraftShare, formatFrom?: number) =>
  savedFromWords("The new settings apply", gameweek, ", and the league gets a letter about it", forDraft, formatFrom);

/** What a failed save leaves, live or in the preview. */
export const unsavedOutcome = "the settings didn't change";
export const saveFailedWords = failedWords(unsavedOutcome);

/** The tabs on the title plate, in the approved pictures' order (docs/design/approved/settings/):
 *  each holds its own panels, and the edits are kept as they switch. */
export const SETTINGS_TABS = ["fixtures", "squad", "draft", "waivers", "trades", "draftOrder", "league"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
/** The tabs outside the Commissioner section, the rules alone: League is for whoever runs it (S03.12),
 *  and last the league's scoring, the Table page's own panels (S12.77). */
export const RULES_TABS = [...SETTINGS_TABS.filter((tab) => tab !== "league"), "scoring"] as const;
export type RulesTab = SettingsTab | (typeof RULES_TABS)[number];
export const settingsTabsLabel = "League settings' tabs";
export const settingsTabWords: Record<RulesTab, string> = {
  fixtures: fixturesTitle,
  squad: squadTitle,
  draft: draftTitle,
  waivers: waiversTitle,
  trades: tradesTitle,
  draftOrder: teamOrderTitle,
  league: leagueTitle,
  scoring: "Scoring",
};

/** The right-hand widgets (README, Interaction notes): what each tab's rules lead to. */
export const gameweeksWidgetTitle = "Gameweeks";
export const editGameweeksWords = "Edit ›";
export const gameweeksLoadingWords = "Loading the gameweeks…"; // one-home-ok: the Gameweeks screen's own words are another feature's, which featureImports keeps out
/** A ticked gameweek before the scoring start, the start itself, and an unticked gameweek. */
export const noScoresWords = "No scores";
export { notUsedWords, scoringStartsWords } from "../shared/when/words";
export const draftWidgetTitle = "The draft";
export const draftRoundsLabel = "Rounds";
export const draftPicksLabel = "Picks";
export const draftTeamsLabel = "Teams";
/** The draft's start once it has begun. */
export const draftBegunWords = "Started";
export const draftOverWords = stateWords.over;
export const draftRoomWords = "Draft room ›";
export const draftOrderLinkWords = "Draft order ›";
/** The Trades tab's widget (S08.30). */
export const inReviewWidgetTitle = inReviewWords;
export const inReviewLoadingWords = "Loading the trades in review…";
export const tradeInReviewWords = (fromTeamName: string, toTeamName: string) => `${fromTeamName} ⇄ ${toTeamName}`;
export const reviewEndsAtWords = (when: string) => `Ends ${when}`;
export const noneInReviewWords = "None in review";
export const tradesLinkWords = `${menuWords.trades} ›`;
/** The Draft order tab's widget: the snake's second round (S04.18). */
export const roundTwoWidgetTitle = "Round 2";
export const reversedWords = "Reversed";
/** The Squad tab's widget, read-only (S03.10). */
export const presetsWidgetTitle = "Formation presets";
