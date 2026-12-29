import type { ReactNode } from "react";
import { TERM_ENTRIES } from "../../guide/paths";
import { provisionalWords } from "../../shared/match/words";
import { GuideTerm } from "../GuideTerm";

/** The "Not final" tag on live points, until the gameweek's are final (spec/10 S10.10): the
 *  matchup's head, league home's scores (S10.25), the league's and the competition's tables, a
 *  team's results, the player card's points and a match's sheets. Its hover is the Guide's entry
 *  on it, else `fallback`; a sheet's or the card's tag reads its own `children`. */
export function NotFinal({ className, fallback, children = provisionalWords }: { className?: string; fallback?: string; children?: ReactNode }) {
  return (
    <GuideTerm entry={TERM_ENTRIES.notFinal} fallback={fallback} className={className}>
      {children}
    </GuideTerm>
  );
}
