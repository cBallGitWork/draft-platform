import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { otherTeamPath } from "./paths";

/** A team's name as a link to its page, read-only (S12.35; tapping it on Table or Matchup, S12.68):
 *  the name is the link's whole words, so a chip or the manager's name beside it stays outside.
 *  `className` is the caller's, such as a name on its team's colour taking that ink. On the phone it
 *  is the tap size, as the site's other links are; the desk's rows keep their height. */
export function TeamLink({ leagueId, teamId, className, children }: { leagueId: string; teamId: string; className?: string; children: ReactNode }) {
  return (
    <Link to={otherTeamPath(leagueId, teamId)} className={`inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0${className === undefined ? "" : ` ${className}`}`}>
      {children}
    </Link>
  );
}
