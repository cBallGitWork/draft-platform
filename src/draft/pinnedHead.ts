import { useCallback, type RefCallback } from "react";

// The draft room's title bar stays at the top of the window on the desk, its auto-pick notice with
// it (S04.47; styles.css, `pinned-head`). What stays under it, the players list's bar and column
// heads and the right-hand column, sits at its height, measured, never a typed number, as the notice
// and a second row of facts change it; the window keeps a row reached with Tab clear of them all.

/** The title bar's height, in px, on the page's root, which what sticks under it reads. */
export const PINNED_HEAD_VAR = "--pinned-head";

/** The ref for the pinned title bar: it keeps `PINNED_HEAD_VAR` at the bar's height while it is up. */
export function usePinnedHead(): RefCallback<HTMLDivElement> {
  return useCallback((element: HTMLDivElement | null) => {
    if (element === null) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty(PINNED_HEAD_VAR, `${element.offsetHeight}px`);
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(element);
    return () => {
      resized.disconnect();
      root.style.removeProperty(PINNED_HEAD_VAR);
    };
  }, []);
}
