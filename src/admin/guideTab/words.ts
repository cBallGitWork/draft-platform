// What the admin dashboard's Guide tab says (S23.13; docs/design/approved/admin, Guide): its
// sections and entries down the left, the open entry on the right. The entries themselves are
// held data.

import { emptyGuideWords, loadingGuideWords } from "../../shared/guideWords";

export const guideEditWords = {
  listTitle: "Sections and entries",
  loading: loadingGuideWords,
  empty: emptyGuideWords,
  entries: (count: number) => (count === 0 ? "empty" : `${count} ${count === 1 ? "entry" : "entries"}`),
  /** Tactics' formation and classic-side entries, each under a row of its own (S23.7). */
  presets: "Formations",
  classics: "Classic sides",
  /** They come and go with the formations list (S23.16). */
  followsFormations: "Follows formations",
  /** S23.13: an entry moves up and down among those shown with it, the end one's greyed. */
  up: "Up",
  down: "Down",
  moveUpLabel: (entry: string) => `Move ${entry} up`,
  moveDownLabel: (entry: string) => `Move ${entry} down`,
  /** S23.17: an added entry goes to the foot of another section. */
  moveTo: "Move to",
  moveToLabel: (entry: string) => `Move ${entry} to another section`,
  addEntry: (section: string) => `+ Add an entry to ${section}`,
  /** S23.13: a section is named in place, and added at the foot of the list. */
  rename: "Rename",
  renameLabel: (section: string) => `Rename ${section}`,
  sectionName: (section: string) => `New name for ${section}`,
  newSectionName: "New section's name",
  addSection: "Add a section",
  /** S23.14 and S23.17: only an empty section goes, and Tactics never does. */
  removeSection: "Remove section",
  /** Starts with the button's own words, so a screen reader's name holds what it shows. */
  removeSectionLabel: (section: string) => `Remove section ${section}`,
  notEmpty: "Remove or move its entries first",
  holdsFormations: "Holds the formations, so it stays",
  newEntry: "New entry",
  /** An added entry's; a formation's or classic side's has none (S23.16). */
  removeEntry: "Remove entry",
  removeEntryAsked: (entry: string) => ({ question: `Remove ${entry} from the Guide? It can't be undone.`, yes: "Remove it" }),
  title: "Title",
  section: "Section",
  text: "Text",
  /** S23.9 and S23.18: plain text, and the one link it can make. */
  textHint: "Type [Rules] to link to the league's rules.",
  save: "Save",
  /** S23.15: no drafts and no Publish. */
  savedAtOnce: "Managers see it as soon as you save",
};
