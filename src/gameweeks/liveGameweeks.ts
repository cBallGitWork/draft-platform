import { useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { clockHourOf } from "../../convex/home/homeAt";
import { deadlineMapOf } from "../../convex/gameweeks/nextGameweek";
import type { HeldPendingClaim } from "../../convex/waivers/waiverClaims";
import type { HeldWaivers, WaiversView } from "../../convex/waivers/waiverOrder";
import { claimsDueAt, heldWaiversAt, underWayAt, waiversAt } from "../../convex/waivers/runsAhead";
import { refusalOf } from "../shared/refusal";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import type { GameweeksSeam, WaiversNow } from "./seam";
import { runNowFailedWords, setFailedWords } from "./words";

/** The Waivers panel's facts at `minute`, from the league's waivers (`view`, as `held` shows them
 *  at it) and its pending claims (`S08.31`). Pure. */
function waiversNowAt(held: HeldWaivers, { drafted, locked, windowOpen, runs }: WaiversView, claims: readonly Pick<HeldPendingClaim, "claimableFrom">[], minute: number): WaiversNow {
  return {
    underWay: underWayAt(deadlineMapOf(held.clock.gameweeks), held.clock.underWay, minute),
    claimsDue: claimsDueAt(claims, minute),
    freeAgency: locked ? "locked" : drafted && windowOpen ? "open" : "closed",
    nextRun: runs[0]?.at ?? null,
  };
}

/** The gameweeks seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/gameweeks/leagueGameweeks.ts, convex/waivers/waiverRunNow.ts); any other failure is
 *  logged and said plainly. The lock, free agency, the next run and the claims due move with the
 *  clock, so they are worked out here at the screen's minute (#2008), from the waivers asked for
 *  the hour, the last answer held across the hour's turn (#1777). */
export const liveGameweeks: GameweeksSeam = {
  useLeagueGameweeks(leagueId) {
    const gameweeks = useQuery(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });
    const scoringStart = useQuery(api.gameweeks.scoringStart.ofLeague, { leagueId })?.start;
    const set = useMutation(api.gameweeks.leagueGameweeks.setUsed);
    const setUsed = useCallback(
      (gameweek: number, used: boolean) =>
        refusalOf(() => set({ leagueId, gameweek, used }), `Ticking gameweek ${gameweek}`, setFailedWords),
      [set, leagueId],
    );
    const minute = useMinute();
    const loaded = useQuery(api.waivers.waiverOrder.ofLeague, { leagueId, hour: clockHourOf(minute) });
    const held = useLastLoaded(loaded, leagueId);
    const claims = useQuery(api.waivers.waiverClaims.pending, { leagueId });
    const shown = useMemo(() => {
      if (held === undefined || claims === undefined) return undefined;
      const view = loaded !== undefined ? waiversAt(loaded, minute) : heldWaiversAt(held, minute);
      return view && waiversNowAt(held, view, claims, minute);
    }, [loaded, held, claims, minute]);
    const waivers = useLastLoaded(shown, leagueId);
    const run = useMutation(api.waivers.waiverRunNow.runNow);
    const runWaiversNow = useCallback(() => refusalOf(() => run({ leagueId }), "Running waivers now", runNowFailedWords), [run, leagueId]);
    return { gameweeks, scoringStart, setUsed, waivers, runWaiversNow };
  },
};
