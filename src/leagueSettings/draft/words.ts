// The Draft tab's words: the start date, the pick clock, auto-pick and where undrafted players go.

import { DRAFT_FEWEST_TEAMS, PICK_SECONDS_FEWEST, PICK_SECONDS_MOST } from "../../../convex/draft/draftLimits";
import type { UndraftedGoTo } from "../../../convex/draft/draftRules";
import { DRAFT_OVER_SUBJECT } from "../../../convex/mail/draftLetterWords";
import { screenMoment } from "../../../convex/shared/moments";
import { noNumberWords } from "../../rules/words";
import { failedWords } from "../../shared/words";
import { inUnit, type PickClockUnit } from "../pickClock";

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
export { savedNoteWords as draftStartSavedWords } from "../../shared/controls/words";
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
export const missedPicksUnitWords = (misses: number) => (misses === 1 ? "missed pick" : "missed picks");
export const missedPicksLabel = "Missed picks before auto-pick";
/** spec/04, Auto-pick. */
export const missedPicksHint = "A clock that runs out counts as a missed pick. Auto-pick takes from his queue, then the ranking.";
export const neverAutoPickWords = "Never: the clock runs for every pick.";
export const blankMissedPicksWords = noNumberWords(missedPicksLabel, "turn auto-pick after missed picks off");
/** "Waivers", not the Glossary's "released", as League settings keeps the rule's name (Craig, 18 Nov
 *  2026; the approved Draft tab, #3354). */
export const undraftedLabel = "Undrafted players go to";
export const undraftedWords: Record<UndraftedGoTo, string> = { waivers: "Waivers", freeAgents: "Free agents" };
