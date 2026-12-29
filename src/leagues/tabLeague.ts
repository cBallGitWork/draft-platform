import { useMemo, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeaguesSeam } from "./seam";

// A tab stays in the league it opened in, or was last switched to in it (#4456): the league saved
// on the server (convex/leagues/lastLeague.ts) only decides where the app opens next, so switching
// on the phone never redraws a draft room or a half-written letter open on the laptop.

/** What of signIn/account:signedInAs this needs. */
type Account = { email: string; switchableLeagueIds: readonly Id<"leagues">[]; currentLeagueId: Id<"leagues"> | null };

/** The league this tab holds, and whose it is, so signing in as someone else drops it. */
type Held = { email: string; leagueId: Id<"leagues"> };

/** `account` with this tab's league as its current one, and `leagues` whose switch moves this tab.
 *  The tab takes the saved league as it opens, and again only when its own is no longer one the
 *  person can be in (they left it, were taken out, it is being deleted). While `waiting` (a sign-in
 *  link still being checked) it takes nothing, as taking up an invite saves its league only then
 *  (S13.20, #4578). */
export function useTabLeague<A extends Account>(
  account: A | null | undefined,
  leagues: LeaguesSeam,
  waiting = false,
): { account: A | null | undefined; leagues: LeaguesSeam } {
  const [held, setHeld] = useState<Held | null>(null);
  const kept = account && held?.email === account.email && account.switchableLeagueIds.includes(held.leagueId) ? held.leagueId : null;
  const saved = account?.currentLeagueId ?? null;
  // Taken up during the render, React's pattern for state that follows a prop.
  if (!waiting && account && kept === null && saved !== null && account.switchableLeagueIds.includes(saved)) setHeld({ email: account.email, leagueId: saved });

  const email = account?.email;
  const switchLeague = leagues.switchLeague;
  const tabLeagues = useMemo<LeaguesSeam>(
    () => ({
      ...leagues,
      switchLeague: async (leagueId) => {
        const refused = await switchLeague(leagueId);
        if (refused === null && email !== undefined) setHeld({ email, leagueId });
        return refused;
      },
    }),
    [leagues, switchLeague, email],
  );

  const currentLeagueId = kept ?? saved;
  const tabAccount = useMemo(() => (account ? { ...account, currentLeagueId } : account), [account, currentLeagueId]);
  return { account: tabAccount, leagues: tabLeagues };
}
