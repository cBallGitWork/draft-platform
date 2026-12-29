import { useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { clockAt, clockHourOf, flaggedStartersAt, leagueHomeAt, type HomeClock } from "../../convex/home/homeAt";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useAskToRun } from "../mail/liveMail";
import type { HomeSeam } from "./seam";

/** League home's clock at the minute `now` (a hook): undefined while its times load. */
function useClock(leagueId: Id<"leagues">, now: number): HomeClock | undefined {
  const times = useLastLoaded(useQuery(api.home.homeClock.clockOf, { leagueId, hour: clockHourOf(now) }), leagueId);
  return useMemo(() => (times === undefined ? undefined : clockAt(times, now)), [times, now]);
}

/** The league home seam filled in by Convex. No read takes the minute: the small clock query takes
 *  only the hour and sends its times, judged here at the minute (homeAt.ts's `clockAt`, #2005), and
 *  the rest take what that says, so they are read again only when their data changes (#1550). Each
 *  read's last answer is held while its next loads (the league's home across a gameweek's turn, the
 *  matchday's lines across its matches changing), so the home doesn't blank when the clock moves on. */
export const liveHome: HomeSeam = {
  useLeagueHome: (leagueId, now) => {
    const clock = useClock(leagueId, now);
    const held = useLastLoaded(
      useQuery(api.home.leagueHome.ofLeague, clock === undefined ? "skip" : { leagueId, gameweek: clock.gameweek }),
      leagueId,
    );
    const open = clock?.matchday ?? null;
    const commentary = useLastLoaded(
      useQuery(api.home.leagueHome.matchdayOf, open === null ? "skip" : { leagueId, ...open }),
      `${leagueId}/${open?.gameweek}`,
    );
    return useMemo(() => {
      if (held === undefined) return undefined;
      if (open === null) return leagueHomeAt(held, null, now);
      return commentary === undefined ? undefined : leagueHomeAt(held, { gameweek: open.gameweek, commentary }, now);
    }, [held, open, commentary, now]);
  },
  useGameweek: (leagueId, now) => useClock(leagueId, now)?.gameweek,
  useRunLeagueJobs: (leagueId, now) => {
    const gameweek = useClock(leagueId, now)?.gameweek;
    return useLastLoaded(useQuery(api.home.runLeague.jobs, gameweek === undefined ? "skip" : { leagueId, gameweek }), leagueId);
  },
  // The lineup of the next gameweek still to lock: a locked one's waits on no one (S16.8, #4347).
  useFlaggedStarters: (leagueId, now) => {
    const gameweek = useClock(leagueId, now)?.lineupGameweek;
    const held = useLastLoaded(
      useQuery(api.home.leagueHome.flaggedStarters, gameweek === undefined || gameweek === null ? "skip" : { leagueId, gameweek }),
      leagueId,
    );
    // With no gameweek there is no lineup to flag, whatever the last one held.
    if (gameweek === null) return [];
    return held === undefined ? undefined : flaggedStartersAt(held, now);
  },
  useRecap: (leagueId, gameweek) => useQuery(api.home.recaps.ofGameweek, gameweek === undefined ? { leagueId } : { leagueId, gameweek }),
  useLeagueNews: (leagueId, asked) => useQuery(api.home.leagueNews.ofLeague, { leagueId, ...asked }),
  useCalendarMonth: (leagueId, month) => useQuery(api.home.calendar.ofMonth, { leagueId, ...month }),
  useLatestMail: (leagueId) => useQuery(api.mail.mail.latest, { leagueId }),
  useAskToRun,
};
