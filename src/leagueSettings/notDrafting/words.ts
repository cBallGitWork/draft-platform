// What "We're not drafting" says on the Draft tab (S04.54), for a league whose squads the
// commissioner filled by hand, beside the tab's own words (../words.ts). Why the server refused is
// in convex/draft/notDrafting.ts.

import { failedWords } from "../../shared/words";

/** The button's row, its hint, what it asks once more, and the Starts row's words once pressed. */
export const notDraftingWords = {
  label: "No draft",
  button: "We're not drafting",
  hint: "Every squad is filled. With no draft, this opens trades, free agents and waivers now.",
  question: "Open trades, free agents and waivers with no draft?",
  note: "There's no going back: the league can't draft after this.",
  yes: "We're not drafting",
  no: "Keep the draft",
  fixed: "No draft. The squads were filled by hand.",
};
/** What a failed press leaves, live or in the preview. */
export const unchangedNotDraftingOutcome = "the league is still waiting to draft";
export const notDraftingFailedWords = failedWords(unchangedNotDraftingOutcome);
