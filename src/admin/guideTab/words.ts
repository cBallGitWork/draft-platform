// What the admin dashboard's Guide tab says (S23.13; docs/design/approved/admin, Guide): its
// sections and entries down the left, the open entry on the right. The entries themselves are
// held data.

import { emptyGuideWords, loadingGuideWords } from "../../shared/guideWords";

export const guideEditWords = {
  listTitle: "Sections and entries",
  listAside: "What managers see in the Guide, in this order",
  loading: loadingGuideWords,
  empty: emptyGuideWords,
  entries: (count: number) => (count === 0 ? "empty" : `${count} ${count === 1 ? "entry" : "entries"}`),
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
