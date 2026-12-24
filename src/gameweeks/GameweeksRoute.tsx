import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { everyTeamClaimsLinkFor } from "../myTeam/claims/paths";
import { GameweeksPage } from "./GameweeksPage";
import type { GameweeksSeam } from "./seam";

/** The gameweeks page for a league its runner opens, its view read through the seam; the scoring
 *  start's Edit › opens `settingsPath`, the league's settings where the page sits, `inSection` is
 *  GameweeksPage's, and `claimsLink` gives See them ›, to wherever this runner sees every team's claims. */
export function GameweeksRoute({
  league,
  seam,
  settingsPath,
  inSection,
  claimsLink,
}: {
  league: LeagueSummary;
  seam: GameweeksSeam;
  settingsPath: string;
  inSection?: boolean;
  claimsLink?: boolean;
}) {
  const claims = claimsLink ? everyTeamClaimsLinkFor(league.teamName) : undefined;
  return <GameweeksPage view={seam.useLeagueGameweeks(league.leagueId)} settingsPath={settingsPath} inSection={inSection} claimsLink={claims} />;
}
