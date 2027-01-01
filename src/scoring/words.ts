// What Player scoring and the rules editor say, in one place for Craig to change in the pull
// request. Why the server refused a change is in convex/scoring/siteScoring.ts
// (`siteScoringRefusals`, and the scoring set's reasons in convex/scoring/scoringSet.ts), and
// reaches the screen as is.

import { AREAS, SLOT_POSITIONS, type Area, type SlotPosition } from "../../convex/lineup/pitch";
import { shownPosition } from "../../convex/positions/positionTables";
import { screenMoment } from "../../convex/shared/moments";
import { gameweekShort, timeOfDayWords, whenWords } from "../shared/when/words";
import { gameweekWords, noNumberWords, savedFromWords } from "../rules/words";
import { LINE_NAMES, type Line } from "../../convex/shared/lineNames";
import { AREA_WORDS, atMostWords, failedWords, figureWords, LINE_WORDS, POSITION_NAMES, STAT_WORD } from "../shared/words";
import type { PerCount, Pricing, Shape } from "./editing";
import type { RowCount } from "./scoringRows";

export const liveTabWords = "Live";
export const draftTabWords = "Not announced";
export const SCORING_TITLE = "Player scoring";
export const categoriesLabel = "Categories";
export const loadingWords = "Loading the scoring…";
/** Under the panes for everyone but the admin (spec/14, Who owns it). */
export const readOnlyWords = "Only the admin can change the scoring.";
export const wholePointsReadWords = "Points are whole only.";
export const fractionsReadWords = "Points can be fractions, such as 0.5 a tackle.";

export const everyoneWords = "Everyone";
/** How finely a category is priced: its keys, and the left pane's summary beside its name. */
export const pricingWords: Record<Pricing, string> = { all: everyoneWords, byArea: "By area", byPosition: "By position" };
export const pricingLabel = "Points set for";
/** A category's mark on the changes not announced yet, against the live set. */
export const changeMarks = { new: "New", changed: "Changed" } as const;
export const bandsWords = "Bands";
/** "1 per 3", for a per-number rule the same for all. */
export const perCountSummary = ({ points, every }: PerCount) => `${pointsWords(points)} per ${every}`;

/** A number of points as the editor shows it outside a box. */
export const pointsWords = figureWords;

export const addCategoryLabel = "Category to add";
export const addWords = "Add";
export const allScoredWords = "Every stat already has a category.";
export const removeCategoryWords = "Remove this category";

/** Making an own stat (spec/14, Own stats): catalogue stats added up, each with a weight. */
export const makeOwnStatWords = "Make a stat of your own";
export const ownStatNameLabel = "Name";
export const ownStatShortCodeLabel = "Short code";
/** Each part's boxes, for screen readers: "Stat 2", "Weight of stat 2". */
export const partStatLabel = (part: number) => `Stat ${part}`;
export const partWeightLabel = (part: number) => `Weight of stat ${part}`;
export const removePartLabel = (part: number) => `Remove stat ${part}`;
/** The mark on a band's remove button. */
const removeGlyph = "×";
export const partColumns = { stat: { short: "Stat", long: "Stat" }, weight: { short: "Weight", long: "Weight" }, remove: { short: "Remove", long: "Remove" } } as const;
/** Before the made stat in words: "Counts Tackles + 0.5 × Clearances". */
export const countsWords = "Counts";
export const addPartWords = "Add a stat";
export const makeWords = "Make it";
/** Drops the stat being made, never the other changes. */
export const discardStatWords = "Discard";
/** A name or short code another stat has, beside its box: "Tkl is the short code for Tackles. Pick another." */
export const takenWords = {
  name: () => "There's already a stat with this name. Pick another.",
  shortCode: (code: string, holder: string) => `${code} is the short code for ${holder}. Pick another.`,
} as const;
/** Why an own stat as typed can't be made yet. */
export const ownStatProblemWords = {
  name: "Give it a name.",
  shortCode: "Give it a short code.",
  parts: "Add at least one stat.",
  weight: "Each stat needs a weight.",
} as const;

export const shapeLabel = "Points";
export const shapeWords: Record<Shape, string> = { perAction: "Per action", perCount: "Per so many", bands: "Bands" };
export const bandsHint = "Points for reaching a number.";
export const stackWords = "Add up every band reached";
export const limitWords = "Limit the points";
export const minutesWords = "Needs minimum minutes";
export const limitHint = "Blank means no limit.";

/** The values table's columns, and each box's own name for screen readers. */
export const columnWords = {
  area: "Area",
  position: "Position",
  points: "Points",
  every: "For every",
  bands: "Bands",
  max: atMostWords,
  min: "At least",
  minutes: "After minutes",
  /** The value before this edit, on Live; and the live value, beside one not announced. */
  was: "Was",
  live: "Live",
} as const;
/** A box's name for screen readers: "Points, Defence". */
export const boxLabel = (column: string, row: string) => `${column}, ${row}`;

export const bandFromWords = "From";
export const bandEarnsWords = "earns";
export const addBandWords = "Add a band";
/** A band's row, for its boxes' names: "Goalkeeper, band 2". */
export const bandRowWords = (row: string, band: number) => `${row}, band ${band}`;
export const removeBandWords = removeGlyph;
export const removeBandLabel = (bandRow: string) => `Remove ${bandRow}`;
export const noBandsWords = "No bands, so no points.";

/** Each slot position by its name and code, as "Centre-back (CB)". */
export const POSITION_WORDS = Object.fromEntries(
  SLOT_POSITIONS.map((position) => [position, `${POSITION_NAMES[position]} (${shownPosition(position)})`]),
) as Record<SlotPosition, string>;

/** Live changes a category's values only, so its kind is said, not offered: "Per action, by position." */
export const howItScoresWords = (shape: Shape, pricing: Pricing) => `${[shapeWords[shape], ...(pricing === "all" ? [] : [pricingWords[pricing].toLowerCase()])].join(", ")}.`;
export const valuesOnlyWords = `To change this, use the ${draftTabWords} tab.`;

/** The bottom bar. */
export const wholePointsWords = "Whole points only";
/** Asked before a live save: a fix, which counts at once and gets its letter (convex/scoring/siteScoring.ts). */
export const saveLiveAsked = {
  question: "Save this for every league now? It re-scores the gameweek under way and sends every manager a letter.",
  yes: "Save it",
};
/** The same while the version `name` waits to take effect: the fix goes into it too (spec/14 `S14.48`). */
export const saveLiveWhileWaitingAsked = (name: string) => ({
  question: `${saveLiveAsked.question} The fix goes into ${name} too, except for any value ${name} changes itself.`,
  yes: saveLiveAsked.yes,
});
export const savedWords = (gameweek: number) => savedFromWords("The new scoring applies to every league", gameweek);
/** Worded as League settings words an empty box (#351). */
export const blankBoxWords = (category: string) => noNumberWords(`A box in ${category}`);

/** What a failed save leaves, live or in the preview. */
export const unsavedOutcome = "the scoring didn't change";
export const saveFailedWords = failedWords(unsavedOutcome);

/** The admin's scoring changes (spec/14, Changes and corrections; Craig, 6 Nov 2026, on #368): the
 *  editor's two tabs, the live set saved as a fix and the changes not yet announced, announced from a gameweek. */
export const editorTabsLabel = "Which scoring you edit";
export const savedAtWords = (at: number) => `saved ${whenWords(at)}`;
export const saveFixWords = "Save fix";
export const saveDraftWords = "Save, don't announce";
export const draftSavedWords = "Saved. It changes nothing until announced.";
export const announceGameweekLabel = "Takes effect from";
/** "Gameweek 13, Sat 21 Nov, 12.30pm". */
export const announceGameweekWords = (gameweek: number, takesEffectAt: number) => `${gameweekWords(gameweek)}, ${screenMoment(takesEffectAt)}`;
export const announceWords = "Announce";
export const announcedWords = (name: string, gameweek: number) => `Announced. ${name} applies to every league from ${gameweekWords(gameweek)}.`;
export const saveDraftFirstWords = "Save before you announce.";
/** The server offers only gameweeks the changes' week of notice reaches (convex/scoring/siteVersions.ts). */
export const noAnnounceGameweekWords = "No gameweek is far enough away: scoring changes need 7 days' notice.";
export const draftFailedWords = failedWords("the changes weren't saved");
export const announceFailedWords = failedWords("the scoring changes weren't announced");
/** The rule balance lab on the changes not yet announced (spec/14; #843): run on the saved draft, saving nothing. */
export const runLabWords = "Test on past seasons";
export const runningLabWords = "Testing…";
/** When the test on past seasons ran, and that the changes have moved on since. */
export const ranWords = (at: number) => `Ran ${timeOfDayWords(at)}`;
export const ranBeforeWords = (at: number) => `${ranWords(at)}, before your latest changes`;
export const saveDraftToRunLabWords = "Save before you test.";
export const labFailedWords = failedWords("the test didn't run");

/** The versions list. */
export const versionsTitle = "Versions";
export const versionColumns = {
  name: { short: "Version", long: "Version" },
  kind: { short: "Kind", long: "Changes or fix" },
  announcedAt: { short: "Announced", long: "Announced on" },
  fromGameweek: { short: "From", long: "Takes effect from" },
} as const;
export const comingWords = "Coming";
/** The set the season began on, before any version. */
export const firstSetWords = "First set";
export const FIRST_SET_FROM = 1;
export const openVersionLabel = (name: string) => `${name}: open it`;
/** The picked version's panel. */
export const takesEffectLabel = "Takes effect";
export const effectWords = (gameweek: number, at: number) => `${gameweekShort(gameweek)}, ${whenWords(at)}`;
export { withdrawWords } from "../shared/controls/words";
export const withdrawAsked = (name: string) => ({ question: `Withdraw ${name}? It goes back to not announced and every manager gets a letter.`, yes: "Withdraw it" });

/** The set in force, in the right column. */
export const inForceLabel = "In force";
export const inForceWords = (name: string, gameweek: number) => `${name}, from ${gameweekShort(gameweek)}`;
export const yesNoWords = (yes: boolean) => (yes ? "Yes" : "No");
export const withdrawFailedWords = failedWords("the scoring changes weren't withdrawn");

/** The Table page's Scoring tab (spec/12 S12.19; 1440-scoring.png): what a player scores in each area, read only,
 *  for every manager. */
export const SCORING_TAB_TITLE = "Scoring";
/** The areas as the picture heads them, the two long ones cut short. */
const areaShortWords: Record<Area, string> = { ...AREA_WORDS, defensiveMidfield: "Defensive mid", attackingMidfield: "Attacking mid" };
/** Its columns: the stat, then each area. */
export const scoringColumns = {
  stat: { short: STAT_WORD, long: STAT_WORD },
  ...(Object.fromEntries(AREAS.map((area) => [area, { short: areaShortWords[area], long: AREA_WORDS[area] }])) as Record<Area, { short: string; long: string }>),
};
/** A classic league's columns: the stat, then each of its positions, back to front (spec/22 `S22.13`, `S22.22`). */
export const classicScoringColumns = {
  stat: scoringColumns.stat,
  ...(Object.fromEntries(LINE_NAMES.map((line) => [line, { short: line, long: LINE_WORDS[line] }])) as Record<Line, { short: string; long: string }>),
};
/** A row's name: "Assists", "Saves, every 3", "Minutes, 60 or more", "Minutes, 1 to 59". */
export function scoringRowWords(name: string, count: RowCount): string {
  switch (count.kind) {
    case "each":
      return name;
    case "every":
      return count.every === 1 ? name : `${name}, every ${count.every}`;
    case "band":
      if (count.to === null) return `${name}, ${count.from} or more`;
      return count.from >= count.to ? `${name}, ${count.from}` : `${name}, ${count.from} to ${count.to}`;
  }
}
/** Figures where only one holds, by the player's position: "5 or 6". */
const orFigures = (figures: readonly number[]) => figures.map(figureWords).join(" or ");
/** An area whose positions are worth different points: "5 or 6". */
export const splitPointsWords = orFigures;
/** Where a stat scores nothing, for screen readers: the screen shows the empty mark. */
export const noPointsHereWords = "No points";
/** What the picked row needs before it counts, and the most and least it can come to in a match. */
export const minutesNeededWords = (minutes: readonly number[]) => `Only counts if he plays ${orFigures(minutes)} minutes.`;
export const mostInAMatchWords = (points: readonly number[]) => `At most ${orFigures(points)} points a match.`;
export const leastInAMatchWords = (points: readonly number[]) => `Never below ${orFigures(points)} points a match.`;
/** Which area a player scores in (spec/14, How a rule scores), under the picked row's points. */
export const scoresByPositionWords = "A player scores by the position he starts in: a centre-back at full-back scores as defence. Out of position he still scores by his own position, with no role or instruction points.";
/** In a classic league a man scores by his own position, whatever slot he fills (spec/22 `S22.19`). */
export const scoresByLineWords = "A player scores by his own position, wherever he starts.";
/** In a classic league, where This set would name the site's changes: classic's set is its own. */
export const classicSetWords = "Classic scoring. The site's scoring changes don't apply to it.";

/** The set in force: when it was announced (its stored name stays off a manager's screen; Craig,
 *  18 Nov 2026), its first gameweek, and what it changed, the rest on the scoring changes page. */
export const THIS_SET_TITLE = "This set";
export const thisSetLabels = { announced: "Announced", from: "In force from", changed: "Changed" } as const;
export const changedWords = (first: string, more: number) => (more === 0 ? first : `${first}, and ${more} more`);
export { noVersionsWords, patchNotesLinkWords } from "../shared/words";
export { NOTHING_SCORES_DIFFERENTLY as nothingScoresDifferentlyWords } from "../../convex/scoring/patchChanges";

/** Over what the version still to come changes. */
export const versionChangesLabel = "Changes";
