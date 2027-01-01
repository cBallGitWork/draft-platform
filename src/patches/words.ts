// What the scoring changes banner and page say (a patch is "scoring changes" on screen; Craig, 18 Nov 2026), in one place for Craig to change in the pull
// request. What each version changed is worked out on the server (convex/scoring/patchChanges.ts),
// and reaches the screen as is.

import { LOCALE, screenMoment } from "../../convex/shared/moments";
import { ROLE_TARGET_MARGIN } from "../../convex/balanceLab/balanceLabLimits";
import { failedWords, patchNotesLinkWords, thousandsWords } from "../shared/words";
import { dayWords, seasonShortWords } from "../shared/when/words";
import type { VersionNotes } from "./seam";

/** The page's title; the links to it say the same. */
export { patchNotesLinkWords as PATCH_NOTES_TITLE, noVersionsWords, patchNotesLinkWords } from "../shared/words";
export const loadingWords = "Loading the scoring changes…";
export const notesHint = "Gameweeks played before a version keep the scoring they had.";

/** Whether a version is planned changes or a fix, on the page and the admin's list. Its stored name
 *  (26_27.2) stays off a manager's screen: the date says which set (Craig, 18 Nov 2026). */
export const KIND_WORDS: Record<VersionNotes["kind"], string> = { patch: "Changes", fix: "Fix" };
/** When a version is in force from, in the viewer's own zone (convex/shared/moments.ts, #442). */
export const fromWords = (at: number) => `From ${screenMoment(at)}`;
/** A version made only by reordering the categories. */
export { NOTHING_SCORES_DIFFERENTLY as nothingScoresDifferentlyWords } from "../../convex/scoring/patchChanges";

/** The rule balance lab's report (spec/14, The rule balance lab; #843), on the draft patch and in a
 *  patch's notes. */
export const labTitle = "Rule balance lab";
/** Which past seasons it ran on, its starts and those skipped: "On 21/22 to 25/26: 41,820 starts, 96 skipped". */
export const labSummaryWords = (seasons: readonly number[], starts: number, skipped: number) => {
  const first = seasons.at(0);
  const last = seasons.at(-1);
  if (first === undefined || last === undefined) return "No past season is loaded yet, so there are no starts to test on.";
  const on = first === last ? seasonShortWords(first) : `${seasonShortWords(first)} to ${seasonShortWords(last)}`;
  return `On ${on}: ${thousandsWords(starts)} real starts, each in the formation position he started in. ${thousandsWords(skipped)} skipped, as they fit none.`;
};
export const labColumns = {
  slot: { short: "Pos", long: "Formation position" },
  role: { short: "Role", long: "Role" },
  target: { short: "Target", long: `Target role adjustment per start. Off target if the average is more than ${ROLE_TARGET_MARGIN} away.` },
  average: { short: "Avg", long: "Average per start" },
  starts: { short: "Starts", long: "Starts tested on" },
  check: { short: "Check", long: "Off target, or not tested" },
} as const;
export const offTargetWords = "Off target";
/** A role scoring a stat Sportmonks never sent for the past seasons (Craig, 7 Nov 2026, on #843). */
export const notTestedWords = (stats: readonly string[]) => `Not tested: no past ${stats.join(", ")}`;
export const noStartsWords = "No starts";
export const noRolesWords = "The set scores no roles.";
const pastDayFormat = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric" });
/** The day of a past starter's match: "4 Mar 2023". */
export const pastDayWords = (at: number) => pastDayFormat.format(at);
/** Past starters whose match gives no position the pitch has, so each is given none (spec/14
 *  S14.25; Craig, 13 Nov 2026, on #1541): the count, over the first `named` of them. */
export const noPositionWords = (count: number, named: number) =>
  `Players in past XIs with no position: ${thousandsWords(count)}${named > 0 && named < count ? `, first ${named}` : ""}`;
/** The set scores no team instructions (spec/05 Team instructions), so none are checked. */
export const noTeamInstructionsWords = "The set scores no team instructions.";
/** How many of the clubs' real XIs the team instructions were tested on (spec/14 S14.9; Craig, 12
 *  Nov 2026, on #1541), and the ones "short of a player", where one starter's place maps to no slot
 *  or his stats never arrived. */
export const xisTestedWords = (xis: number, short: number) => `${thousandsWords(xis)} XIs, ${thousandsWords(short)} short of a player`;
/** A report kept before the averages (#1541): its instructions are each "not tested". */
export const instructionsUntestedHint = "No team instructions were tested when this report was saved.";
export const instructionColumns = {
  instruction: { short: "Team instruction", long: "Team instruction" },
  average: { short: "Avg", long: "Average for a whole XI" },
  xis: { short: "XIs", long: "XIs tested on" },
} as const;
/** A team instruction with its stats all held, on a report kept before the averages (#1541). */
export const notTestedYetWords = "Not tested";
/** A team instruction no past XI was tested on: none in a shape it allows, or no past season is loaded. */
export const noXisWords = "No XIs";

/** The notice, from a patch's announcement until it takes effect: "Scoring changes from Sunday 1
 *  November at noon GMT." */
export const bannerWords = (takesEffectAt: number) => `Scoring changes from ${screenMoment(takesEffectAt)}.`;
/** The same as a tag in a page's title bar: "Scoring changes 8 Jan", and without its day where the
 *  bar is full. Pressed, it says all of `bannerWords`. */
export const tagShortWords = patchNotesLinkWords;
export const tagWords = (takesEffectAt: number) => `${tagShortWords} ${dayWords(takesEffectAt)}`;
export const dismissWords = "Dismiss";
/** What a dismissal that failed left. */
export const dismissFailedWords = failedWords("the banner wasn't dismissed");
