import { useEffect, useRef } from "react";
import { nextPageWords, pageShownWords, previousPageWords } from "../shared/controls/words";
import type { Paged } from "../shared/usePages";

const PAGE_BUTTON = "min-h-tap min-w-tap text-fact hover:underline lg:min-h-row lg:min-w-0";

/** Under a list shown a page at a time (Scouting's approved picture): which of its rows are shown,
 *  "1 to 17 of 214", said again as the page turns, and the page either side of it by how many it
 *  holds, "Next 17". Nothing while every row is on the one page. A button that goes as its last
 *  page is reached hands the keyboard to the other, so it never falls back to the top of the
 *  screen. `turned` runs after a page is turned, such as to bring the list's top back into view. */
export function Pager({ pages, turned }: { pages: Paged<unknown>; turned?: () => void }) {
  const next = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLButtonElement>(null);
  const pressed = useRef<"next" | "previous" | null>(null);
  useEffect(() => {
    if (pressed.current === null) return;
    const [same, other] = pressed.current === "next" ? [next, previous] : [previous, next];
    pressed.current = null;
    (same.current ?? other.current)?.focus({ preventScroll: true });
  }, [pages.first]);
  const turn = (which: "next" | "previous") => {
    pressed.current = which;
    pages.turnTo(which === "next" ? pages.page + 1 : pages.page - 1);
    turned?.();
  };
  if (pages.before === 0 && pages.after === 0) return null;
  return (
    <div className="flex items-center gap-3 border-t border-panel-rule px-3 py-1 text-soft">
      <span role="status">{pageShownWords(pages.first, pages.last, pages.total)}</span>
      {pages.before > 0 && (
        <button ref={previous} type="button" onClick={() => turn("previous")} className={PAGE_BUTTON}>
          {previousPageWords(pages.before)}
        </button>
      )}
      {pages.after > 0 && (
        <button ref={next} type="button" onClick={() => turn("next")} className={PAGE_BUTTON}>
          {nextPageWords(pages.after)}
        </button>
      )}
    </div>
  );
}
