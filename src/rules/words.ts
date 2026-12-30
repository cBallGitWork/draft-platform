// What the screens editing a league's rules say alike, in one place for Craig to change in the
// pull request.

import { gameweekWords } from "../shared/when/words";
import type { DraftShare } from "../../convex/rules/leagueSettingsPart";
import { partWords } from "../../convex/rules/rulesLetterWords";
import { andListWords, capitalised } from "../../convex/shared/moments";

export { gameweekWords };

/** The rules were saved, by someone else or in another tab, while these were being edited (Craig, 22 Oct 2026: warn). The
 *  server's refusal, naming them, replaces this once a save is tried. */
export const overtakenWords = "The rules have been saved somewhere else since you started. Your changes can't be saved.";
export const loadLatestWords = "Drop your changes and load the latest";

/** The save bar. */
export const appliesFromWords = "Changes apply from";
/** A change that counts for the league's draft at once, not from the next gameweek (#4450):
 *  "Changes apply to this draft", or with others that wait, "Draft settings apply to this draft,
 *  the rest from Gameweek 22". */
export const appliesToWords = "Changes apply to";
export const thisDraftWords = "this draft";
export const partsApplyToWords = (parts: readonly string[]) => `${capitalised(andListWords(parts.map(partWords)))} apply to`;
export const restFromWords = ", the rest from";
/** Where signings take a squad change only from its gameweek (#4646): "Changes apply to this
 *  draft, signings from Gameweek 22", or with others that wait, "Draft settings and squad limits
 *  apply to this draft, the rest and signings from Gameweek 22". */
const signingsFromWords = ", signings from";
const restAndSigningsFromWords =", the rest and signings from";
/** A format change that counts from an earlier gameweek than the rest (#4637): "Format applies
 *  from Gameweek 22, the rest from Gameweek 23", or after this draft's parts, "Draft settings
 *  apply to this draft, the format from Gameweek 22, the rest from Gameweek 23". */
export const formatAppliesFromWords = "Format applies from";
export const formatFromWords = ", the format from";
/** What comes before the gameweek after "this draft", for a change that counts for it in part. */
export const laterFromWords = ({ which, signingsWait }: DraftShare) =>
  which === "all" ? signingsFromWords : signingsWait ? restAndSigningsFromWords : restFromWords;
export const saveWords = "Save";
export const discardWords = "Discard";
export const unchangedWords = "No changes yet.";
/** League settings' bar while a change waits to be saved (docs/design/approved/settings/1440.png). */
export const notSavedWords = "Not saved";
/** A save went through: "Saved. The new settings apply from Gameweek 9", then anything else the
 *  save did (Craig, 1 Nov 2026, on #351: "Word them alike"). What of it `forDraft` names counts for
 *  this draft (#4450): "Saved. The new settings apply to this draft", or "Saved. The draft settings
 *  apply to this draft, the rest from Gameweek 9". Where signings wait for a squad change, they
 *  are named with the gameweek (#4646): "Saved. The new settings apply to this draft, signings
 *  from Gameweek 9". A format change from an earlier gameweek than the rest names both (#4637):
 *  "Saved. The format applies from Gameweek 22, the rest from Gameweek 23". */
export function savedFromWords(applies: string, gameweek: number, also = "", forDraft?: DraftShare, formatFrom?: number): string {
  const format = formatFrom === undefined ? "" : `${formatFromWords} ${gameweekWords(formatFrom)}`;
  if (forDraft === undefined || forDraft.which === "none") {
    return formatFrom === undefined
      ? `Saved. ${applies} from ${gameweekWords(gameweek)}${also}.`
      : `Saved. The format applies from ${gameweekWords(formatFrom)}${restFromWords} ${gameweekWords(gameweek)}${also}.`;
  }
  const later = `${laterFromWords(forDraft)} ${gameweekWords(gameweek)}`;
  if (forDraft.which === "all") return `Saved. ${applies} to ${thisDraftWords}${forDraft.signingsWait ? later : ""}${also}.`;
  return `Saved. The ${andListWords(forDraft.parts.map(partWords))} apply to ${thisDraftWords}${format}${later}${also}.`;
}
/** A box left empty stops the save: "Squad has no number. Fill it in, or put 0, then save." */
export const noNumberWords = (box: string, orElse?: string) => `${box} has no number. Fill it in${orElse === undefined ? "" : `, or ${orElse}`}, then save.`;
