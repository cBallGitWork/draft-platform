import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { playerCardPath } from "./paths";

/** A player's name as a link to his card in the league (spec/12, the player card: "opened from any
 *  player's name anywhere"). On the phone it is the tap size, as the site's other links are; the
 *  desk's rows keep their height. `className` is the caller's, such as a held man's grey. */
export function PlayerCardLink({ leagueId, playerCode, className, children }: { leagueId: string; playerCode: number; className?: string; children: ReactNode }) {
  return (
    <Link to={playerCardPath(leagueId, playerCode)} className={`inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0${className === undefined ? "" : ` ${className}`}`}>
      {children}
    </Link>
  );
}
