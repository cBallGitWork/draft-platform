import { useEffect, type RefObject } from "react";
import { ESCAPE_KEY, KEY_DOWN, POINTER_DOWN } from "./browserEvents";

/** While `open`, Escape or a press anywhere outside `box` closes what hangs from `toggle`; Escape
 *  hands the keyboard back to it. */
export function useClosesAway({ open, close, box, toggle }: { open: boolean; close: () => void; box: RefObject<HTMLElement | null>; toggle: RefObject<HTMLElement | null> }): void {
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== ESCAPE_KEY) return;
      close();
      toggle.current?.focus();
    };
    const closeOutside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    document.addEventListener(KEY_DOWN, closeOnEscape);
    document.addEventListener(POINTER_DOWN, closeOutside);
    return () => {
      document.removeEventListener(KEY_DOWN, closeOnEscape);
      document.removeEventListener(POINTER_DOWN, closeOutside);
    };
  }, [open, close, box, toggle]);
}
