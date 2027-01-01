import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ESCAPE_KEY, KEY_DOWN, POINTER_DOWN, SCROLL } from "../shared/browserEvents";
import { shortThenLongName } from "../shared/controls/words";

/** On what already answers a tap where no button or link does: a table's row that opens a man on a
 *  press anywhere, `<tr {...TAKES_THE_TAP} onClick>`. */
export const TAKES_THE_TAP = { "data-takes-the-tap": "" } as const;
/** What a tap on a short word inside it belongs to. */
const ALREADY_TAPPED = "a, button, label, [data-takes-the-tap]";

/** A short word standing for a long one, such as a club's three letters: the long one on hover, in
 *  a small plate beside it on a tap, and after the short one for a screen reader (Craig, 1 Jan 2027,
 *  on #5101; spec/12 `S12.93`). Inside a button, a link or a row that opens something the tap is
 *  that thing's own, and the long word is in what a screen reader calls it. */
export function ShortFor({ short, long, className }: { short: string; long: string; className?: string }) {
  const word = useRef<HTMLElement>(null);
  const [plate, setPlate] = useState<CSSProperties | null>(null);
  const open = plate !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => setPlate(null);
    // A press on the word itself is left to its own click, which closes the plate too.
    const closeOutside = (event: PointerEvent) => {
      if (!word.current?.contains(event.target as Node)) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === ESCAPE_KEY) close();
    };
    document.addEventListener(POINTER_DOWN, closeOutside);
    document.addEventListener(KEY_DOWN, closeOnEscape);
    document.addEventListener(SCROLL, close, true);
    return () => {
      document.removeEventListener(POINTER_DOWN, closeOutside);
      document.removeEventListener(KEY_DOWN, closeOnEscape);
      document.removeEventListener(SCROLL, close, true);
    };
  }, [open]);
  return (
    <>
      <abbr
        ref={word}
        title={long}
        aria-label={shortThenLongName({ short, long })}
        onClick={({ currentTarget }) => {
          if (currentTarget.closest(ALREADY_TAPPED) === null) setPlate(open ? null : besideIt(currentTarget.getBoundingClientRect()));
        }}
        className={className === undefined ? "no-underline" : `${className} no-underline`}
      >
        {short}
      </abbr>
      {open &&
        createPortal(
          <span role="tooltip" data-ink="light" style={plate} className="fixed z-30 max-w-1/2 bg-panel-solid px-2 py-1 text-data text-fact shadow-bevel-panel">
            {long}
          </span>,
          document.body,
        )}
    </>
  );
}

/** Where the plate stands: under the word, or over it in the screen's lower half, and growing
 *  towards the middle, so no edge cuts it. */
function besideIt({ top, bottom, left, right }: DOMRect): CSSProperties {
  const { innerWidth, innerHeight } = window;
  return {
    ...(top > innerHeight / 2 ? { bottom: innerHeight - top } : { top: bottom }),
    ...(left > innerWidth / 2 ? { right: innerWidth - right } : { left }),
  };
}
