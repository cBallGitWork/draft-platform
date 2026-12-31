// What "We're not drafting" says on the Draft tab (S04.54), for a league whose squads the
// commissioner filled by hand, beside the tab's own words (../words.ts). Why the server refused is
// in convex/draft/notDrafting.ts.

import { NO_DRAFT_SUBJECT } from "../../../convex/mail/draftLetterWords";
import { failedWords } from "../../shared/words";

/** The button's row, its hint, what it asks once more, and the one row left once pressed, under the
 *  same label, as docs/design/approved/settings/1440-draft-by-hand*.png have them. */
export const notDraftingWords = {
  label: NO_DRAFT_SUBJECT,
  button: "We're not drafting",
  hint: "Opens trades, free agents and waivers now.",
  question: "Open trades, free agents and waivers with no draft?",
  note: "The league can't draft after this. Open trade offers with a pick in them are called off.",
  yes: "We're not drafting",
  no: "Keep the draft",
  fixed: "The squads were filled by hand.",
};
/** What a failed press leaves, live or in the preview. */
export const unchangedNotDraftingOutcome = "the league is still waiting to draft";
export const notDraftingFailedWords = failedWords(unchangedNotDraftingOutcome);
