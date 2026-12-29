import { TERM_ENTRIES } from "../guide/paths";
import { GuideTerm } from "../ui/GuideTerm";
import { provisionalWords } from "./words";

/** The "Not final" tag on live points, until the gameweek's are final (spec/10 S10.10): the
 *  matchup's head, and league home's scores (S10.25). Its hover is the Guide's entry on it. */
export function NotFinal({ className }: { className?: string }) {
  return (
    <GuideTerm entry={TERM_ENTRIES.notFinal} className={className}>
      {provisionalWords}
    </GuideTerm>
  );
}
