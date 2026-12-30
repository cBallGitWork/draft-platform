import type { ReactNode } from "react";
import { bookingsWords, chipWords, doubtKindWords, type HisFlag } from "../shared/words";

type Chip = "injured" | "suspended" | "doubt" | "noGame" | "oneBookingAway";

/** A man out wears the red card for a ban and the cross for anything else, by what the server says
 *  keeps him out, the admin's pick over the feed's (S06.16). Out or doubtful beats no game (S05.57);
 *  the server sends no game only for a man who can play. */
function chipOf({ availability, sidelineKind }: HisFlag): Chip {
  if (availability === "doubtful") return "doubt";
  if (availability !== "out") return "noGame";
  return sidelineKind === "suspension" ? "suspended" : "injured";
}

/** Each chip as plate.md draws it: a red cross on white, a red card, a yellow card, an orange square
 *  with a dark upright bar, a grey square with a dark flat bar, so its shape alone tells it apart. */
const DRAWN: Record<Chip, ReactNode> = {
  injured: (
    <>
      <rect width="12" height="12" className="fill-fact" />
      <path d="M4.5 1.5H7.5V4.5H10.5V7.5H7.5V10.5H4.5V7.5H1.5V4.5H4.5Z" className="fill-card-red" />
    </>
  ),
  suspended: <rect x="2" y="0.5" width="8" height="11" className="fill-card-red stroke-ground" />,
  oneBookingAway: <rect x="2" y="0.5" width="8" height="11" className="fill-figure stroke-ground" />,
  doubt: (
    <>
      <rect width="12" height="12" className="fill-event" />
      <rect x="5" y="2.5" width="2" height="7" className="fill-ground" />
    </>
  ),
  noGame: (
    <>
      <rect width="12" height="12" className="fill-form-drawn" />
      <rect x="2.5" y="5" width="7" height="2" className="fill-ground" />
    </>
  ),
};

/** A man's status chips (S05.57, S05.58, S05.59, S05.60; plate.md, Status chips after the name):
 *  his mark, out, doubtful or no game, then the yellow card while he is one booking from a ban, each
 *  saying what it is on hover (S12.8). `className` sizes and places each chip; a second sits beside
 *  the first, or below it where `stacked` (a chip placed absolutely, at a shirt's corner). A doubt
 *  with room for it, as in a panel, is the word on orange (the approved player card). */
export function StatusChip({ flag, className, stacked = false }: { flag: HisFlag | undefined; className: string; stacked?: boolean }) {
  if (flag === undefined) return null;
  const words = chipWords(flag);
  const mark = words === null ? null : <OneChip chip={chipOf(flag)} words={words} className={className} />;
  const oneAway = flag.oneBookingAway ?? null;
  if (oneAway === null) return mark;
  const yellow = <OneChip chip="oneBookingAway" words={bookingsWords(oneAway)} className={mark !== null && stacked ? `${className} translate-y-full` : className} />;
  return mark === null ? yellow : (
    <>
      {mark} {yellow}
    </>
  );
}

/** The flag of a man who has left the Premier League, as the server's `LEFT_FLAG` gives it: the red
 *  cross, as an injured man's (spec/12 S12.69). */
const LEFT_FLAG: HisFlag = { availability: "out", availabilityReason: null, sidelineKind: "injury" };

/** The red cross of a man who has left the Premier League (S12.69), for a read that sends only
 *  whether he has (`gone`), not his flag: none for one who hasn't. */
export function LeftChip({ gone, className }: { gone: boolean; className: string }) {
  return gone ? <StatusChip flag={LEFT_FLAG} className={className} /> : null;
}

function OneChip({ chip, words, className }: { chip: Chip; words: string; className: string }) {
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
