import { useCallback, useId, useRef, useState } from "react";
import { QuietBoundary } from "../shared/QuietBoundary";
import { useClosesAway } from "../shared/useClosesAway";
import type { NoticeLook } from "../ui/pageNotice";
import { NoticeLine, useWaitingPatch } from "./NoticeLine";
import type { PatchesSeam } from "./seam";
import { tagShortWords, tagWords } from "./words";

/** The scoring notice as a tag in a page's title bar (spec/14 S14.44): pressed, it opens what and
 *  when, the patch notes and the cross. Nothing while no patch waits, and
 *  nothing where its read fails: it stands on every page, so it never takes one down. */
export function PatchTag({ seam, ...look }: NoticeLook & { seam: PatchesSeam }) {
  return (
    <QuietBoundary>
      <WaitingTag seam={seam} {...look} />
    </QuietBoundary>
  );
}

function WaitingTag({ seam, short = false, opensFrom = "right", className = "" }: NoticeLook & { seam: PatchesSeam }) {
  const waiting = useWaitingPatch(seam);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const detailsId = useId();
  useClosesAway({ open, close, box, toggle });
  if (waiting === null) return null;
  return (
    // On a phone the details span the screen under the tag, wherever in the bar it wraps to.
    <div ref={box} data-notice className={`lg:relative ${className}`}>
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
        className="flex min-h-tap items-center bg-alert px-3 font-semibold whitespace-nowrap text-event shadow-event-edge lg:min-h-bar-control"
      >
        {short ? tagShortWords : tagWords(waiting.takesEffectAt)}
      </button>
      {open && (
        <div id={detailsId} data-ink="light" className={`absolute inset-x-2 z-20 bg-panel-solid text-fact shadow-bevel-panel lg:top-full lg:w-max ${opensFrom === "left" ? "lg:right-auto lg:left-0" : "lg:right-0 lg:left-auto"}`}>
          <NoticeLine seam={seam} waiting={waiting} />
        </div>
      )}
    </div>
  );
}
