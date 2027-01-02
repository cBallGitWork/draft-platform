import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { clockHourOf } from "../../../convex/home/homeAt";
import { heldWaiversAt, pendingClaimsAt, waiversAt } from "../../../convex/shared/runsAhead";
import { refusalOf } from "../../shared/refusal";
import { useFirstRuns } from "../../shared/useFirstRuns";
import { useLastLoaded } from "../../shared/useLastLoaded";
import { useMinute } from "../../shared/useMinute";
import type { ClaimChanges, ClaimsSeam } from "./seam";
import { claimFailedWords } from "./words";

/** The claims' seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/waivers/waiverClaims.ts); any other failure is logged and said plainly. */
export const liveClaims: ClaimsSeam = {
  // The claims don't take the minute: the run that can first take each player is worked out here at
  // it (useFirstRuns.ts, #2008), so they are read again only when they change.
  usePendingClaims: function usePendingClaims(leagueId) {
    const held = useQuery(api.waivers.waiverClaims.pending, { leagueId });
    const firstRunOf = useFirstRuns(leagueId);
    return useMemo(() => (held === undefined || firstRunOf === undefined ? undefined : pendingClaimsAt(held, firstRunOf)), [held, firstRunOf]);
  },
  // Asked for the hour, never the minute (#2008): the next runs, the lock and the window move on with
  // the clock, so they are worked out here at the screen's minute (runsAhead.ts's `waiversAt`). The
  // last answer is held across the hour's turn, so the order never flashes off (#1777); once a
  // deadline past its hour ends a gameweek it sent no order for, the last minute's stays up (#4731).
  useWaivers: function useWaivers(leagueId) {
    const minute = useMinute();
    const loaded = useQuery(api.waivers.waiverOrder.ofLeague, { leagueId, hour: clockHourOf(minute) });
    const held = useLastLoaded(loaded, leagueId);
    const shown = useMemo(() => {
      if (loaded !== undefined) return waiversAt(loaded, minute);
      return held === undefined ? undefined : heldWaiversAt(held, minute);
    }, [loaded, held, minute]);
    return useLastLoaded(shown, leagueId);
  },
  useClaimChanges: function useClaimChanges() {
    const rank = useMutation(api.waivers.waiverClaims.rank);
    const withdraw = useMutation(api.waivers.waiverClaims.withdraw);
    const changeDrop = useMutation(api.waivers.waiverClaims.changeDrop);
    return useMemo<ClaimChanges>(
      () => ({
        rank: (leagueId, claimIds) => refusalOf(() => rank({ leagueId, claimIds }), "Ranking waiver claims", claimFailedWords),
        withdraw: (leagueId, claimId) => refusalOf(() => withdraw({ leagueId, claimId }), "Withdrawing a waiver claim", claimFailedWords),
        changeDrop: (leagueId, claimId, dropPlayerId) => refusalOf(() => changeDrop({ leagueId, claimId, dropPlayerId }), "Changing a claim's drop", claimFailedWords),
      }),
      [rank, withdraw, changeDrop],
    );
  },
};
