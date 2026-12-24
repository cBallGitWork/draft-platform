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
  useEntryText: (entry) => {
    const text = useQuery(api.guide.entryTexts.entryText, entry === null ? "skip" : { entry });
    return entry === null ? null : text;
  },
  useTextHits: (term) => {
    const blank = term.trim() === "";
    const hits = useQuery(api.guide.guideSearch.search, blank ? "skip" : { term });
    return blank ? NO_HITS : hits;
  },
  useEdits: function useEdits() {
    const editEntry = useMutation(api.guide.guide.editEntry);
    const editFormationEntry = useMutation(api.guide.guide.editFormationEntry);
    const addEntry = useMutation(api.guide.guide.addEntry);
    const removeEntry = useMutation(api.guide.guide.removeEntry);
    const moveEntry = useMutation(api.guide.guide.moveEntry);
    const moveFormationEntry = useMutation(api.guide.guide.moveFormationEntry);
    const moveFormationBlock = useMutation(api.guide.guide.moveFormationBlock);
    const addSection = useMutation(api.guide.guide.addSection);
    const renameSection = useMutation(api.guide.guide.renameSection);
    const removeSection = useMutation(api.guide.guide.removeSection);
    const moveSection = useMutation(api.guide.guide.moveSection);
    return useMemo<GuideEdits>(
      () => ({
        editEntry: (entryId, title, text) => refusalOf(() => editEntry({ entryId, title, text }), "Editing a Guide entry", changeFailedWords),
        editFormationEntry: (formation, text) => refusalOf(() => editFormationEntry({ formation, text }), "Editing a formation's Guide entry", changeFailedWords),
        addEntry: (sectionId, title, text) => refusalOf(() => addEntry({ sectionId, title, text }), "Adding a Guide entry", changeFailedWords),
        removeEntry: (entryId) => refusalOf(() => removeEntry({ entryId }), "Removing a Guide entry", changeFailedWords),
        moveEntry: (entryId, sectionId, place) => refusalOf(() => moveEntry({ entryId, sectionId, place }), "Moving a Guide entry", changeFailedWords),
        moveFormationEntry: (formation, place) => refusalOf(() => moveFormationEntry({ formation, place }), "Moving a formation's Guide entry", changeFailedWords),
        moveFormationBlock: (kind, place) => refusalOf(() => moveFormationBlock({ kind, place }), "Moving the Guide's formation entries", changeFailedWords),
        addSection: (title) => refusalOf(() => addSection({ title }), "Adding a Guide section", changeFailedWords),
        renameSection: (sectionId, title) => refusalOf(() => renameSection({ sectionId, title }), "Renaming a Guide section", changeFailedWords),
        removeSection: (sectionId) => refusalOf(() => removeSection({ sectionId }), "Removing a Guide section", changeFailedWords),
        moveSection: (sectionId, place) => refusalOf(() => moveSection({ sectionId, place }), "Moving a Guide section", changeFailedWords),
      }),
      [editEntry, editFormationEntry, addEntry, removeEntry, moveEntry, moveFormationEntry, moveFormationBlock, addSection, renameSection, removeSection, moveSection],
    );
  },
};
