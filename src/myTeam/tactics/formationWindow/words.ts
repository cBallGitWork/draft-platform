// What the formation window says (the approved formation window), in one place for Craig to change
// in the pull request.

import type { BackLineScoring } from "../../../../convex/lineup/presets";
import { countInWords, signedWords } from "../../../../convex/shared/numberWords";
import { standingLineWords } from "../words";

export { cancelWords } from "../../../shared/controls/words";
export { inUseWords, savePresetWords } from "../words";

export const WINDOW_TITLE = "Formation and presets";
export const inUseNowWords = "In use now";
export const closeWindowLabel = "Close the formation window";
export const groupsLabel = "Groups";
export { yourPresetsWords as YOUR_PRESETS } from "../words";
export const yourPresetsLine = "formation, roles and team instructions, not players";
export { formationsWords as FORMATIONS_HEAD } from "../words";
export const backGroupWords = (back: number | string) => `Back ${back}`;
/** A back group's name as a lookup matches it: any group's, or one's ("Back 4"). */
export const backGroupPattern = (back: number | string = String.raw`\d`) => new RegExp(`^${backGroupWords(back)}`);
export const CLASSIC_FORMATIONS = "Classic formations";
export const classicFormationsLine = "famous sides, with their roles and team instructions";
/** The classic formations' text, Claude's until Craig rewrites it (spec/05, The pitch). */
export const sampleTextWords = "Sample text";
export const savePresetLine = "Your formation, roles and team instructions";
export const MODERN = "Modern";
export const toComeWords = "to come";
export const applyWords = "Use this";
export const noRolesChangedWords = "No change";
/** The roles a formation brings in or loses, two of one counted: "Poacher, two Anchors"; none where
 *  it keeps them all. */
export const rolesChangedWords = (roles: ReadonlyMap<string, number>) =>
  roles.size === 0 ? noRolesChangedWords : [...roles].map(([role, count]) => (count === 1 ? role : `${role} ×${count}`)).join(", ");
/** What a formation's own back line scores in place of the site's: "Keeper and defenders: clean
 *  sheet +3, −1 for every goal let in"; "None" for a formation with no values of its own. */
export const costsWords = (backLine: BackLineScoring | null) =>
  backLine === null ? "None" : `Keeper and defenders: clean sheet ${signedWords(backLine.cleanSheet)}, ${signedWords(backLine.goalConceded)} for every goal let in`;
export const appliesHead = "Applies";
export const gainsHead = "Plus";
export const losesHead = "Minus";
export const unlocksHead = "Instructions";
export const costsHead = "Costs";
/** What a plain formation does when used (spec/05, The pitch). */
export const appliesWords = (name: string) =>
  `Your XI in a ${name}. Players stay in defence, midfield or attack where there's room. Anyone left over goes to the front of the bench. Each keeps his role if his new position has it.`;
/** What a classic formation does when used (spec/05, The pitch; #991): its shape, roles and
 *  instructions. */
export const classicFormationAppliesWords = (formation: string) =>
  `The ${formation}, with its roles and both team instructions. Your players stay; anyone without a place in the XI goes to the bench. Change a role or an instruction and it becomes custom.`;
/** A classic formation's preview title after its name: "1988-89, Sacchi, 4-4-2". */
export const classicFormationTitleWords = (subtitle: string, formation: string) => `${subtitle}, ${formation}`;
export const previewLabel = (name: string) => `${name}, each position and its role`;
/** A slot of the preview nobody in the squad can fill, and the line saying so (`S05.81`). */
export const emptyInPreviewWords = "Empty";
export const shortInPreviewWords = (short: number) =>
  `${standingLineWords({ short, noKeeper: false, areas: [] })}. Nobody in your squad can play ${short === 1 ? "one" : countInWords(short)} of these positions.`;

/** A saved plan (spec/05, Saved plans; Craig, 6 Nov 2026, #992): its preview's line, what loading
 *  it applies (one saved before #990 holds no team instructions), one whose formation the league no
 *  longer has, and saving one. */
export const yourPresetWords = (formation: string) => `Your preset, ${formation}`;
export const appliesPlanWords = (formation: string, withInstructions: boolean) =>
  `The ${formation}${withInstructions ? ", with its roles and both team instructions" : " and its roles"}. Your players stay; anyone without a place in the XI goes to the bench.`;
export const notAllowedWords = "no longer allowed";
export const deletePlanLabel = (name: string) => `Delete ${name}`;
export const planNameLabel = "Preset name";
export const saveWords = "Save";
export const replaceQuestion = (name: string) => `Replace '${name}'?`;
export const replaceWords = "Replace";
export const plansLoadingWords = "Loading your presets…";

/** Data not held yet, in its place (plate.md, Marks: a placeholder). */
export const subtitlePlaceholder = (name: string) => `${name}'s subtitle: ${toComeWords}`;
export const descriptionPlaceholder = (name: string) => `What ${name} does: ${toComeWords}`;
export const modernPlaceholder = `Modern sides: ${toComeWords}`;
