// What League settings says, in one place for Craig to change in the pull request. Why the server
// refused a change is in convex/rules/ (`rulesRefusals`, and leagueRulesCheck.ts's reasons), and
// reaches the screen as is.

import { DRAFT_FEWEST_TEAMS, PICK_SECONDS_FEWEST, PICK_SECONDS_MOST } from "../../convex/draft/draftLimits";
import { DRAFT_OVER_SUBJECT } from "../../convex/mail/draftLetterWords";
import type { UndraftedGoTo } from "../../convex/draft/draftRules";
import { MOST_IN_SQUAD } from "../../convex/leagues/leagueLimits";
import type { Area } from "../../convex/lineup/pitch";
import type { LeagueRules, TradeReview, WEEKDAYS } from "../../convex/rules/leagueRulesShape";
import type { DraftShare } from "../../convex/rules/leagueSettingsPart";
import type { DoubleGameweekRule } from "../../convex/scoring/values";
import { capitalised, screenMoment, twelveHourWords } from "../../convex/shared/moments";
import type { Line } from "../../convex/shared/lineNames";
import { hoursWords } from "../../convex/shared/time";
import type { TieBreak } from "../../convex/table/standings";
import { REVIEW_MS } from "../../convex/trades/tradeLimits";
import { WAIVER_MS } from "../../convex/waivers/waiverLimits";
import { noNumberWords, savedFromWords } from "../rules/words";
import { savedBesideWords } from "../shared/controls/words";
import { afterLastMatchWords } from "../shared/when/words";
import { AREA_WORDS, atMostWords, BID_ORDER_TITLE, commissionerVetoWords, failedWords, inReviewWords, leagueVoteWords, menuWords, notSetWords, pointsAgainstWords, pointsForWords, stateWords } from "../shared/words";
import { inUnit, type PickClockUnit } from "./pickClock";

export const SETTINGS_TITLE = "League settings";
/** League settings' name in the league's own menu, where every manager reads the rules (S03.12). */
export const RULES_TITLE = "Rules";
export const loadingWords = "Loading the league settings…";

/** The first tab, the league's head-to-heads (Craig, 24 Dec 2026, on #3353); its address keeps "fixtures". */
export const fixturesTitle = "Matchups";
/** The Matchups tab's way to the Table page, where the commissioner swaps matchups (spec/01 `S01.15`). */
export const swapMatchupsWords = "Swap matchups ›";
export const gamesLabel = "Games a gameweek";
export const gamesUnit = "head-to-heads per team";
export const blankGamesWords = noNumberWords(gamesLabel);
/** The format (spec/03, S03.1): its lock, and why, is said again by the server's refusal. */
export const formatLabel = "Format";
export const formatWords: Record<LeagueRules["format"], string> = { headToHead: "Head-to-head", totalPoints: "Total points" };
export const formatHint = "Locked once the first scored gameweek begins, so the table means the same all season.";
/** spec/03: both matches count by default. */
export const doubleGameweekLabel = "Double gameweeks";
export const doubleGameweekWords: Record<DoubleGameweekRule, string> = { bothMatches: "Both matches count", bestMatch: "Best match" };
/** The deadline (spec/03, S03.3). */
export const deadlineLabel = "Deadline";
export const deadlineUnit = "minutes before the gameweek's first kick-off";
export const blankDeadlineWords = noNumberWords(deadlineLabel);

/** The table's tie-breaks, whose order the commissioner changes (spec/03, S03.2). */
export const tableTitle = "Table";
export const tieBreaksLabel = "Tie-breaks, in order";
export const tieBreakWords: Record<TieBreak, string> = { pointsFor: pointsForWords, headToHead: formatWords.headToHead, pointsAgainst: pointsAgainstWords };

export const squadTitle = "Squad";
export const squadMaximumLabel = "Most players in a squad";
/** The same box's row, the approved picture's short label. */
export const squadMaximumRowLabel = "Most players";
export const squadMaximumHint = `Sets the draft's rounds. ${MOST_IN_SQUAD} at most.`;
/** Why the draft can't start without a squad size limit (Craig, 5 Nov 2026, on #1088: "Can't start
 *  without a max"). */
export const noSquadSizeWords = "The draft can't start without a squad size limit. It has one round for each squad place.";
export const blankSquadMaximumWords = noNumberWords(squadMaximumLabel);
/** Each area's limits, one table (the approved picture): the fewest in the squad (spec/03, Squad
 *  make-up), and the fewest and most on the pitch (S03.10). */
export const areaLimitsLabel = "Each area";
export const areaLimitsColumns = { squad: "In the squad", fewestStarting: "Fewest starting", mostStarting: "Most starting" } as const;
/** Each area's boxes, for screen readers: "Defence, fewest in the squad". */
export const areaMinimumLabel = (area: Area) => `${AREA_WORDS[area]}, fewest in the squad`;
export const fewestStartingLabel = (area: Area) => `${AREA_WORDS[area]}, fewest starting`;
export const mostStartingLabel = (area: Area) => `${AREA_WORDS[area]}, most starting`;
export const areaLimitsHint = "A player who plays two areas counts in one, whichever helps.";
/** S05.65: a most starting of 11 is no limit at all, said beside its box. */
export const noMaximumWords = "no max";
export const blankAreaMinimumWords = (area: Area) => noNumberWords(areaMinimumLabel(area), "put 0");
export const blankFewestStartingWords = (area: Area) => noNumberWords(fewestStartingLabel(area), "put 0");
export const blankMostStartingWords = (area: Area) => noNumberWords(mostStartingLabel(area));
/** A classic league's limits, one position to a row (docs/design/approved/settings/1440-squad-classic.png). */
export const lineLimitsLabel = "Each position";
export const fewestLineLabel = (line: Line) => `${line}, fewest starting`;
export const mostLineLabel = (line: Line) => `${line}, most starting`;
export const blankFewestLineWords = (line: Line) => noNumberWords(fewestLineLabel(line), "put 0");
export const blankMostLineWords = (line: Line) => noNumberWords(mostLineLabel(line));
export const clubLimitLabel = "Players from one club";
/** The club limit's tick: "At most" on screen, read out whole. */
export const clubMaximumShown = atMostWords;
export const clubMaximumWords = "A limit on players from one club";
/** spec/03's carry-over, which no rule holds yet: a placeholder in its place (the approved picture). */
export const carryOverLabel = "Carry-over";
export const clubMaximumLabel = "Most players from one club";
export const blankClubMaximumWords = noNumberWords(clubMaximumLabel, "turn the limit off");

export const draftTitle = "Draft";
/** The draft's start date (spec/04, Starting it; Craig, 11 Nov 2026, on #1476), saved with the
 *  rest of the settings. */
export const draftStartLabel = "Starts";
export const clearDraftStartWords = "Clear";
export const draftStartHint = `The draft starts itself at this time. With no date, you start it from the draft room. The date must be in the future, and the league needs at least ${DRAFT_FEWEST_TEAMS} teams.`;
export const draftStartedFixedWords = "The draft has started.";
export const draftOverFixedWords = `${DRAFT_OVER_SUBJECT}.`;
/** Someone set the date to `setNow`, or cleared it (null), while this one was being typed. */
export const draftStartChangedWords = (setNow: number | null) =>
  `The start date was ${setNow === null ? "cleared" : `set to ${screenMoment(setNow)}`} while you were editing, so your change wasn't saved. Save again to use yours.`;
export const draftStartLoadingWords = "Loading the draft's start…";
/** The bar once the date alone is saved (#1780): the settings' words name a gameweek, which a date has none of. */
export { savedNoteWords as draftStartSavedWords } from "../shared/controls/words";
/** What a failed change leaves, live or in the preview. */
export const unchangedDraftStartOutcome = "the draft's start didn't change";
export const draftStartFailedWords = failedWords(unchangedDraftStartOutcome);
export const pickClockLabel = "Time for each pick";
export const pickClockUnitLabel = "Time for each pick, in";
export const pickClockUnitWords: Record<PickClockUnit, string> = { seconds: "Seconds", minutes: "Minutes", hours: "Hours" };
export const pickClockHint = `${PICK_SECONDS_FEWEST} seconds to ${inUnit(PICK_SECONDS_MOST, "hours")} hours. Fixed while the draft runs, unless it's paused.`;
export const blankPickClockWords = noNumberWords(pickClockLabel);
/** The Draft tab's row for auto-pick, the approved picture's short label. */
export const autoPickLabel = "Auto-pick"; // literal-ok: the settings row's label; the draft room's AUTO_PICK_TITLE is another feature's, which featureImports keeps out
/** Missed picks, as the draft room says them (S04.37, S04.38). */
export const autoPickWords = "Auto-pick after missed picks";
/** The Auto-pick line as 1440-draft.png has it: a tick, "After", the box, then the unit. */
export const autoPickAfterWords = "After";
export const missedPicksUnitWords = "missed picks";
export const missedPicksLabel = "Missed picks before auto-pick";
/** spec/04, Auto-pick. */
export const missedPicksHint = "A clock that runs out counts as a missed pick. Auto-pick takes from his queue, then the ranking.";
export const neverAutoPickWords = "Never: the clock runs for every pick.";
export const blankMissedPicksWords = noNumberWords(missedPicksLabel, "turn auto-pick after missed picks off");
/** "Waivers", not the Glossary's "released", as League settings keeps the rule's name (Craig, 18 Nov
 *  2026; the approved Draft tab, #3354). */
export const undraftedLabel = "Undrafted players go to";
export const undraftedWords: Record<UndraftedGoTo, string> = { waivers: "Waivers", freeAgents: "Free agents" };

export const tradesTitle = "Trades";
export const tradeReviewLabel = "An accepted trade is reviewed by";
/** The Trades tab's rows, the approved picture's short labels. */
export const tradeReviewRowLabel = "Review";
export const tradeDeadlineRowLabel = "Trade deadline";
export const tradeReviewWords: Record<TradeReview, string> = {
  none: "No one",
  veto: commissionerVetoWords,
  vote: leagueVoteWords,
};
/** What the chosen review does (the approved picture; spec/08, Trades, and Craig's answers on #383,
 *  31 Oct and 6 Nov 2026). */
export const tradeReviewHints: Record<TradeReview, string> = {
  none: "An accepted trade goes through at once.",
  veto: `The commissioner has ${hoursWords(REVIEW_MS)} to stop it. A trade the commissioner is in goes to the co-commissioner, or to a vote if there isn't one.`,
  vote: `The other managers have ${hoursWords(REVIEW_MS)}. It's blocked only if most managers still playing vote against it.`,
};
export const tradeDeadlineWords = "A trade deadline";
/** The Trade deadline line as 1440-trades.png has it: a tick, "No trades after", the gameweek. */
export const tradeDeadlineAfterWords = "No trades after";
export const tradeDeadlineLabel = "No trades after gameweek";
/** Craig, 6 Nov 2026, on #383. */
export const tradeDeadlineHint = (gameweek: number) => `${capitalised(afterLastMatchWords(gameweek))}, open offers close. A trade already in review still finishes.`;
export const blankTradeDeadlineWords = "The trade deadline has no gameweek. Choose one, or turn the deadline off, then save.";

/** How waivers run (spec/03, spec/08; #1200, the waivers picture's Waivers tab). The tab keeps
 *  "Waivers" as the rule's name; the rest says bids (SPEC.md Glossary, Craig, 18 Nov 2026). */
export const waiversTitle = "Waivers";
export const waiverOrderLabel = BID_ORDER_TITLE;
/** Each order type explained, and when a change applies (Craig, 6 Nov 2026, on #1200; S03.11). */
export const waiverOrderHint =
  "With reverse table order, the bottom of the table bids first. A successful bid sends a team to the back until the gameweek ends, then the order resets. With rolling, a successful bid sends a team to the back, and the order never resets. A change starts at the next deadline, with the order as it stands then.";
export const runsLabel = "Bids settle, UK time";
export const runDayLabel = (run: number) => `Settle ${run}, day`;
export const runTimeLabel = (run: number) => `Settle ${run}, time`;
export const removeRunWords = "Remove";
export const removeRunLabel = (run: number) => `Remove settle time ${run}`;
export const addRunWords = "Add a settle time";
export const runsHint = `Bids settle on every player released for ${hoursWords(WAIVER_MS)} or more. A settle time between a deadline and the gameweek's last match is skipped.`;
export const runTwiceWords = "Two settle times are the same. Change or remove one.";
export const weekdayNames: Record<(typeof WEEKDAYS)[number], string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
/** A run's time of day, 12-hour as every screen says a time: "6pm". */
export const runTimeWords = (hour: number, minute: number) => twelveHourWords(hour, minute);

/** The draft order, which the commissioner sets or draws at random (Craig, 4 Nov 2026, on #1087
 *  and #1089). */
export const teamOrderTitle = "Draft order";
export const teamOrderHint = "A team that joins later goes to the bottom.";
/** At the title plate's far end: the order turns each round (S04.18). */
export const snakeWords = "Snake";
/** The table's heads; the place and the moves are read out only. */
export const teamOrderColumns = {
  place: { short: "Pick", long: "Pick" },
  team: { short: "Team", long: "Team" },
  iPick: { short: "I'll pick", long: "You pick for this team" },
  moves: { short: "Move", long: "Move" },
};
/** Each "I'll pick" tick, for screen readers. */
export const iPickLabel = (team: string) => `I'll pick for ${team}`; // one-home-ok: the draft room's own words are another feature's, which featureImports keeps out
/** Beside Draw at random once the last move, draw or tick has saved: there is no Save bar. */
export const orderSavedWords = savedBesideWords;
export const drawOrderWords = "Draw at random";
export const draftStartedWords = "The draft has started, so this order is fixed.";
export const draftOverOrderWords = `${DRAFT_OVER_SUBJECT}, so this order is fixed.`;
export const teamOrderLoadingWords = "Loading the draft order…";
export const noTeamsWords = "No teams have joined yet.";
export const moveUpWords = "Up";
export const moveDownWords = "Down";
/** Each move button, for screen readers: "Move Team 3 up". */
export const moveUpLabel = (team: string) => `Move ${team} up`;
export const moveDownLabel = (team: string) => `Move ${team} down`;
/** What a failed move leaves, live or in the preview. */
export const unmovedOutcome = "the draft order didn't change";
export const teamOrderFailedWords = failedWords(unmovedOutcome);

export const savedWords = (gameweek: number, forDraft?: DraftShare, formatFrom?: number) =>
  savedFromWords("The new settings apply", gameweek, ", and the league gets a letter about it", forDraft, formatFrom);

/** The scoring start (spec/04, After the draft; Craig, 5 Nov 2026, on #1097), on Matchups (#1190),
 *  saved at once, apart from the settings' Save, as it isn't one of the league's rules rows. */
export const scoringStartLabel = "Scoring starts in";
export const scoringStartHint = "Earlier gameweeks score nothing and have no head-to-heads.";
/** The picker's choice while none is set. */
export const noScoringStartWords = notSetWords;
export const noScoringStartHint = "Not set. Every ticked gameweek scores.";
/** The hints while the league is still to draft: no gameweek scores or fixes the start (S04.53). */
export const noScoringStartToDraftHint = "Not set. Nothing scores before the draft. When it ends, this is set to the next gameweek.";
export const scoringStartToDraftFixedAfter = (deadline: string) => `Fixed after ${deadline}, if the draft is over by then.`;
export const scoringStartToDraftPassedWords = (deadline: string) => `Its deadline, ${deadline}, has passed. When the draft ends, this is set to the next gameweek.`;
export const scoringStartFixedAfter = (deadline: string) => `Fixed after ${deadline}.`;
export const scoringStartFixedWords = (deadline: string) => `Fixed. Its deadline, ${deadline}, has passed.`;
/** None set in a league that has already scored a gameweek, so none set is fixed (#1588). */
export const seasonBegunStartHint = "Fixed. The league has scored a gameweek already, so every ticked gameweek scores.";
export const noScoringStartChoicesWords = "Nothing to choose. No ticked gameweek ahead has a known deadline yet.";
export const scoringStartLoadingWords = "Loading the scoring start…";
/** What a failed change leaves, live or in the preview. */
export const unchangedStartOutcome = "the scoring start didn't change";
export const scoringStartFailedWords = failedWords(unchangedStartOutcome);

/** The League tab (#1975; docs/design/approved/settings/1440-league.png), for whoever runs the
 *  league: most teams and who runs it, saved at once, not from the next gameweek. */
export const leagueTitle = "League";
export const maxTeamsLabel = "Most teams";
export const teamsNowWords = (teams: number) => `${teams} ${teams === 1 ? "team" : "teams"} now`;
export const commissionerLabel = "Commissioner";
export const coCommissionerLabel = "Co-commissioner";
export const coCommissionerHint = "Runs the league with you, but can't delete it or choose who runs it.";
/** No co-commissioner, or no one running a league with no commissioner once its draft starts. */
export const nobodyWords = "Nobody";
/** A manager in the co-commissioner picker: "Priya Nair, Rovers XI". */
export const managerChoiceWords = (name: string, teamName: string) => `${name}, ${teamName}`;
export const byEmailWords = "Someone else, by email";
export const coCommissionerEmailLabel = "Co-commissioner's email";
/** In a league with no commissioner, in place of the Commissioner and Co-commissioner rows (S01.1). */
export const runByLabel = "Run by";
export const runByWords = (name: string) => `${name}, until the draft starts`;
/** The League tab's bar once its changes are saved, as Draft order says it. */
export const leagueSavedWords = orderSavedWords;
export const runnersLoadingWords = "Loading who runs the league…";
export const unchangedMaxTeamsOutcome = "the team limit didn't change";
export const maxTeamsFailedWords = failedWords(unchangedMaxTeamsOutcome);
export const unchangedCoCommissionerOutcome = "the co-commissioner didn't change";
export const coCommissionerFailedWords = failedWords(unchangedCoCommissionerOutcome);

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
