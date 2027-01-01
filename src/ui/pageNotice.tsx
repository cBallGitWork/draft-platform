import { createContext, useContext, type ReactNode } from "react";

// The notice every page shows while scoring changes are coming (src/patches/PatchTag.tsx): a tag in
// the page's own title bar (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"), handed
// down by the frame so this folder needs no feature's code. PageSection (Panel.tsx) draws it; a page
// that draws its own head puts a PageNotice in it.

/** How a page shows the tag: `short` leaves its day out, where the head is full (the player card),
 *  and `opensFrom` is the side of the tag its details line up with on the desk. */
export type NoticeLook = { short?: boolean; opensFrom?: "left" | "right"; className?: string };
type DrawNotice = (look: NoticeLook) => ReactNode;

const PageNoticeContext = createContext<DrawNotice | null>(null);

/** Hands the page below the notice to put in its title bar; null where the frame draws it itself. */
export function PageNoticeProvider({ draw, children }: { draw: DrawNotice | null; children: ReactNode }) {
  return <PageNoticeContext.Provider value={draw}>{children}</PageNoticeContext.Provider>;
}

/** The notice, in the title bar of the page it is drawn on; nothing while there is none. */
export function PageNotice(look: NoticeLook) {
  return useContext(PageNoticeContext)?.(look) ?? null;
}

/** The notice as a frame is given it: the tag for a page's title bar, and the whole-width strip for
 *  the pages whose head has no room for the tag yet (src/frame/AppFrame.tsx). */
export type FrameNotice = { tag: DrawNotice; strip: ReactNode };
