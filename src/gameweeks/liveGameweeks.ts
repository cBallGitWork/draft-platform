import { useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { clockHourOf } from "../../convex/home/homeAt";
import { deadlineMapOf } from "../../convex/gameweeks/nextGameweek";
import type { HeldPendingClaim } from "../../convex/waivers/waiverClaims";
import type { HeldWaivers } from "../../convex/waivers/waiverOrder";
import { claimsDueAt, underWayAt, waiversAt } from "../../convex/waivers/runsAhead";
import { refusalOf } from "../shared/refusal";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import type { GameweeksSeam, WaiversNow } from "./seam";
import { runNowFailedWords, setFailedWords } from "./words";

/** The Waivers panel's facts at `minute`, from the league's waivers sent for its hour and its
 *  pending claims (`S08.31`). Pure. */
function waiversNowAt(held: HeldWaivers, claims: readonly Pick<HeldPendingClaim, "claimableFrom">[], minute: number): WaiversNow {
  const { drafted, locked, windowOpen, runs } = waiversAt(held, minute);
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
    const held = useLastLoaded(useQuery(api.waivers.waiverOrder.ofLeague, { leagueId, hour: clockHourOf(minute) }), leagueId);
    const claims = useQuery(api.waivers.waiverClaims.pending, { leagueId });
    const waivers = useMemo(() => (held === undefined || claims === undefined ? undefined : waiversNowAt(held, claims, minute)), [held, claims, minute]);
    const run = useMutation(api.waivers.waiverRunNow.runNow);
    const runWaiversNow = useCallback(() => refusalOf(() => run({ leagueId }), "Running waivers now", runNowFailedWords), [run, leagueId]);
    return { gameweeks, scoringStart, setUsed, waivers, runWaiversNow };
  },
};
