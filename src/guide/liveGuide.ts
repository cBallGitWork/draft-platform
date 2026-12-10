import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { refusalOf } from "../shared/refusal";
import { changeFailedWords } from "../shared/words";
import type { GuideEdits, GuideSeam } from "./seam";

const NO_HITS = { entries: [], more: false };

/** The Guide's seam filled in by Convex. A blank search asks nothing. An edit refused comes back as
 *  the server's own words; any other failure is logged and said plainly. */
export const liveGuide: GuideSeam = {
  useSections: () => useQuery(api.guide.guide.list, {}),
  useEntryText: (entry) => useQuery(api.guide.entryTexts.entryText, { entry }),
  useTextHits: (term) => {
    const blank = term.trim() === "";
    const hits = useQuery(api.guide.guideSearch.search, blank ? "skip" : { term });
    return blank ? NO_HITS : hits;
  },
  useEdits: function useEdits() {
    const editEntry = useMutation(api.guide.guide.editEntry);
    const editFormationEntry = useMutation(api.guide.guide.editFormationEntry);
    return useMemo<GuideEdits>(
      () => ({
        editEntry: (entryId, title, text) => refusalOf(() => editEntry({ entryId, title, text }), "Editing a Guide entry", changeFailedWords),
        editFormationEntry: (formation, text) => refusalOf(() => editFormationEntry({ formation, text }), "Editing a formation's Guide entry", changeFailedWords),
      }),
      [editEntry, editFormationEntry],
    );
  },
};
