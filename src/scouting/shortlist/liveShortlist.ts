import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { withFirstRuns } from "../../../convex/scouting/playersOrder";
import { refusalOf } from "../../shared/refusal";
import { useFirstRuns } from "../../shared/useFirstRuns";
import type { ShortlistSeam } from "./seam";
import { shortlistChangeFailedWords } from "./words";

/** The shortlist seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/scouting/shortlist.ts); any other failure is logged and said plainly. */
export const liveShortlist: ShortlistSeam = {
  // Each on waivers with the run that can first take him, worked out here as Scouting's list's are.
  useShortlist: (leagueId) => {
    const mine = useQuery(api.scouting.shortlist.mine, { leagueId });
    const runs = useFirstRuns(leagueId);
    return useMemo(() => mine && withFirstRuns(mine, runs), [mine, runs]);
  },
  useShortlistChanges: () => {
    const add = useMutation(api.scouting.shortlist.add);
    const remove = useMutation(api.scouting.shortlist.remove);
    return useMemo(
      () => ({
        add: (leagueId, playerCode) => refusalOf(() => add({ leagueId, playerCode }), "Shortlisting a player", shortlistChangeFailedWords),
        remove: (leagueId, playerCode) => refusalOf(() => remove({ leagueId, playerCode }), "Taking a player off the shortlist", shortlistChangeFailedWords),
      }),
      [add, remove],
    );
  },
};
