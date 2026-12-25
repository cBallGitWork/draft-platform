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
/** An entry whose address is old: it was removed, or never was. */
export const goneWords = "That entry isn't in the Guide. Pick one from the sections.";
/** Between the open entry's section and its title on its plate. */
export const pathGlyph = "›";
/** After a role only some formations offer: the sweeper's and the libero's (spec/05). */
export const backThreeOnlyWords = "Only with three or more centre-backs.";
