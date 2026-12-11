import { useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { claimsDueAt, deadlinesOf, underWayAt } from "../../convex/waivers/runsAhead";
import { refusalOf } from "../shared/refusal";
import { useWaiverClock } from "../shared/useFirstRuns";
import type { GameweeksSeam } from "./seam";
import { runNowFailedWords, setFailedWords } from "./words";

/** The gameweeks seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/gameweeks/leagueGameweeks.ts, convex/waivers/waiverRunNow.ts); any other failure is
 *  logged and said plainly. The lock and the claims due move with the clock, so they are worked
 *  out here at the screen's minute (#2008). */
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
    const at = useWaiverClock(leagueId);
    const claims = useQuery(api.waivers.waiverClaims.pending, { leagueId });
    const waivers = useMemo(
      () =>
        at === undefined || claims === undefined
          ? undefined
          : { underWay: underWayAt(deadlinesOf(at.clock.gameweeks), at.clock.underWay, at.minute), claimsDue: claimsDueAt(claims, at.minute) },
      [at, claims],
    );
    const run = useMutation(api.waivers.waiverRunNow.runNow);
    const runWaiversNow = useCallback(() => refusalOf(() => run({ leagueId }), "Running waivers now", runNowFailedWords), [run, leagueId]);
    return { gameweeks, scoringStart, setUsed, waivers, runWaiversNow };
  },
};
