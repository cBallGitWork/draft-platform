import { TERM_ENTRIES } from "../guide/paths";
import { GuideTerm } from "../ui/GuideTerm";
import type { Reviewer } from "./seam";
import { inReviewGroupWords } from "./words";

/** The chip on a player or pick already in a trade under review, its hover help trade review's
 *  Guide entry (S23.11). */
export function HeldChip({ reviewer }: { reviewer: Reviewer | null }) {
  return (
    <GuideTerm entry={TERM_ENTRIES.tradeReview} className="bg-head px-1 text-ground">
      {inReviewGroupWords(reviewer)}
    </GuideTerm>
  );
}
