import type { ReactNode } from "react";
import { doubtKindWords, flagWords, type HisFlag } from "../shared/words";

type Chip = "injured" | "suspended" | "doubt";

/** Every ban in our recorded Sportmonks payloads has one of these words in its name ("Red Card
 *  Suspension", "Suspended"). The flag holds that name, not whether it is an injury or a ban. */
const BAN = /\bsuspen(sion|ded)\b/i;

/** A man out with no ban named wears the cross, whatever keeps him out: his words say what. */
function chipOf({ availability, availabilityReason }: HisFlag): Chip {
  if (availability === "doubtful") return "doubt";
  return availabilityReason !== null && BAN.test(availabilityReason) ? "suspended" : "injured";
}

/** Each chip as the approved Tactics picture draws it: a red cross on white, a red card, an orange
 *  square with a dark bar, so its shape alone tells it apart. */
const DRAWN: Record<Chip, ReactNode> = {
  injured: (
    <>
      <rect width="12" height="12" className="fill-fact" />
      <path d="M4.5 1.5H7.5V4.5H10.5V7.5H7.5V10.5H4.5V7.5H1.5V4.5H4.5Z" className="fill-card-red" />
    </>
  ),
  suspended: <rect x="2" y="0.5" width="8" height="11" className="fill-card-red stroke-ground" />,
  doubt: (
    <>
      <rect width="12" height="12" className="fill-event" />
      <rect x="5" y="2.5" width="2" height="7" className="fill-ground" />
    </>
  ),
};

/** A man's status chip, for one out or doubtful alone (S05.58, S05.59; plate.md, Tables and panels),
 *  saying what he is on hover (S12.8). `className` sizes and places it. A doubt with room for it, as
 *  in a panel, is the word on orange (the approved player card). */
export function StatusMark({ flag, className }: { flag: HisFlag | undefined; className: string }) {
  const words = flag === undefined ? null : flagWords(flag);
  if (flag === undefined || words === null) return null;
  const chip = chipOf(flag);
  return (
    <span role="img" aria-label={words} title={words} className={`@container inline-block ${className}`}>
      <svg viewBox="0 0 12 12" preserveAspectRatio="xMinYMid" aria-hidden="true" className={`block size-full ${chip === "doubt" ? "@min-chip-word:hidden" : ""}`}>
        {DRAWN[chip]}
      </svg>
      {chip === "doubt" && (
        <span aria-hidden="true" className="hidden bg-event text-center font-bold text-ground @min-chip-word:block">
          {doubtKindWords}
        </span>
      )}
    </span>
  );
}
