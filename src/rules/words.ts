// What the screens editing a league's rules say alike, in one place for Craig to change in the
// pull request.

import { gameweekWords } from "../shared/when/words";

export { gameweekWords };

/** The rules were saved, by someone else or in another tab, while these were being edited (Craig, 22 Oct 2026: warn). The
 *  server's refusal, naming them, replaces this once a save is tried. */
export const overtakenWords = "The rules have been saved somewhere else since you started. Your changes can't be saved.";
export const loadLatestWords = "Drop your changes and load the latest";

/** The save bar. */
export const appliesFromWords = "Changes apply from";
export const saveWords = "Save";
export const discardWords = "Discard";
export const unchangedWords = "No changes yet.";
/** League settings' bar while a change waits to be saved (docs/design/approved/settings/1440.png). */
export const notSavedWords = "Not saved";
/** A save went through: "Saved. The new settings apply from Gameweek 9", then anything else the
 *  save did (Craig, 1 Nov 2026, on #351: "Word them alike"). */
export const savedFromWords = (applies: string, gameweek: number, also = "") => `Saved. ${applies} from ${gameweekWords(gameweek)}${also}.`;
/** A box left empty stops the save: "Squad has no number. Fill it in, or put 0, then save." */
export const noNumberWords = (box: string, orElse?: string) => `${box} has no number. Fill it in${orElse === undefined ? "" : `, or ${orElse}`}, then save.`;
