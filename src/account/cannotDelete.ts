import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { deleteRefusalOf } from "../../convex/signIn/accountWords";

/** Why the person can't delete their account, said before they try: the leagues they run, by the
 *  server's rule (convex/signIn/deleteAccount.ts, spec/25 S25.10); null when they can. The server
 *  judges again, so a league missing from `leagues` is still refused. */
export function whyCannotDelete(leagues: readonly LeagueSummary[]): string | null {
  const running = leagues.filter(({ roles, settingUp }) => settingUp === true || roles.includes("commissioner") || roles.includes("co-commissioner"));
  return deleteRefusalOf(running.map(({ name, roles }) => ({ name, commissioner: roles.includes("commissioner") })));
}
