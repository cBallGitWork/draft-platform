// What the Guide's page says (spec/23), in one place for Craig to change in the pull request. The
// sections and entries themselves are held data, written on the admin's dashboard (S23.13).

/** The page the top bar's link opens, and the link, named for it (S23.3). */
export const GUIDE_TITLE = "Guide";
export const guideLinkWords = GUIDE_TITLE;
/** The panel down the left, and its search box (S23.10). */
export const sectionsTitle = "Sections";
export const searchPlaceholder = "Search the Guide";
/** Tactics' folds of formation entries, with how many each holds (S23.7). */
export const presetsFoldWords = (count: number) => `Formations (${count})`;
export const classicsFoldWords = (count: number) => `Classic sides (${count})`;
/** How many entries a search found, and when there were more than it shows. */
export const hitsWords = (count: number, more: boolean) => (more ? `More than ${count} entries` : count === 1 ? "1 entry" : `${count} entries`);
export const noHitsWords = "Nothing found.";
export const searchingWords = "Searching…";
export const loadingWords = "Loading the Guide…";
export const emptyGuideWords = "Nothing in the Guide yet.";
/** An entry whose address is old: it was removed, or never was. */
export const goneWords = "That entry isn't in the Guide. Pick one from the sections.";
/** Between the open entry's section and its title on its plate. */
export const pathGlyph = "›";

/** The admin dashboard's Guide tab (S23.13; docs/design/approved/admin, Guide): its sections and
 *  entries down the left, the open entry on the right. */
export const guideEditWords = {
  listTitle: "Sections and entries",
  listAside: "What managers see in the Guide, in this order",
  entries: (count: number) => (count === 0 ? "empty" : count === 1 ? "1 entry" : `${count} entries`),
  /** Tactics' formation and classic-side entries, each under a row of its own (S23.7). */
  presets: "Formations",
  classics: "Classic sides",
  /** They come and go with the formations list (S23.16). */
  followsFormations: "Follows formations",
  title: "Title",
  section: "Section",
  text: "Text",
  /** S23.9 and S23.18: plain text, and the one link it can make. */
  textHint: "Plain text. Wrap a word in [Rules] to link the reader's league rules.",
  save: "Save",
  /** S23.15: no drafts and no Publish. */
  savedAtOnce: "Managers see it as soon as you save",
};
