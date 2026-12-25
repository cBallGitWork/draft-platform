import { useMutation } from "convex/react";
import { useCallback } from "react";
import { api } from "../../convex/_generated/api";
import { answerOf } from "../shared/refusal";
import type { DraftListChanges } from "./seam";
import { listChangeFailedWords } from "./words";

/** "Add my whole shortlist" filled in by Convex, for the draft room's queue and Scouting's shortlist (spec/04, S04.26). */
export function useAddShortlist(): DraftListChanges["addShortlist"] {
  const add = useMutation(api.draft.draftLists.addShortlist);
  return useCallback((leagueId) => answerOf(() => add({ leagueId }), "Adding the shortlist to the draft queue", listChangeFailedWords), [add]);
}
