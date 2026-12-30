import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Tailwind's `lg`, from which a screen's panels sit beside its list rather than under it. */
const BESIDE = "(min-width: 64rem)";

const besideQuery = () => window.matchMedia(BESIDE);
const onWidthChange = (changed: () => void) => {
  const query = besideQuery();
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/** Whether the window is the desk's, `lg` and wider, following it as it's resized: for what a
 *  phone has and the desk mustn't, such as a link the desk would tab to unseen (#4755). */
export const useDesk = () => useSyncExternalStore(onWidthChange, () => besideQuery().matches);

/** On a phone, where what a tap opens drops under the list it was tapped in, `reveal()` scrolls
 *  `target` (the panel, or the column it tops) so its top, with its title, is on screen (#4519). Only a
 *  reveal scrolls: a panel open by default or a live update moves nothing, and beside the list nothing
 *  ever does. The scroll waits until `ready` (the panel drawn); `atOpen` reveals it once as the page
 *  opens, for a panel a link named. */
export function useRevealOnPhone<T extends HTMLElement>({ ready = true, atOpen = false }: { ready?: boolean; atOpen?: boolean } = {}) {
  const target = useRef<T>(null);
  const [asked, ask] = useState(atOpen ? 1 : 0);
  const done = useRef(0);
  useEffect(() => {
    if (!ready || done.current === asked) return;
    done.current = asked;
    if (!besideQuery().matches) target.current?.scrollIntoView({ block: "start" });
  }, [asked, ready]);
  const reveal = useCallback(() => ask((times) => times + 1), []);
  return [target, reveal] as const;
}
