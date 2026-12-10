import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { GuideSeam } from "./seam";

const NO_HITS = { entries: [], more: false };

/** The Guide's seam filled in by Convex. A blank search asks nothing. */
export const liveGuide: GuideSeam = {
  useSections: () => useQuery(api.guide.guide.list, {}),
  useEntryText: (entry) => useQuery(api.guide.entryTexts.entryText, { entry }),
  useTextHits: (term) => {
    const blank = term.trim() === "";
    const hits = useQuery(api.guide.guideSearch.search, blank ? "skip" : { term });
    return blank ? NO_HITS : hits;
  },
};
