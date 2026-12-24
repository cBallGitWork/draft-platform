import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { GameweeksPage } from "./GameweeksPage";
import type { GameweeksSeam } from "./seam";

/** The gameweeks page for a league its runner opens, its view read through the seam; the scoring
 *  start's Edit › opens `settingsPath`, the league's settings where the page sits, and `inSection`
 *  and `claimsLink` are GameweeksPage's. */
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
  return <GameweeksPage view={seam.useLeagueGameweeks(league.leagueId)} settingsPath={settingsPath} inSection={inSection} claimsLink={claimsLink} />;
}
