import { createContext, useContext, type ReactNode } from "react";
import type { TopBarState } from "./topBarState";

// The top bar's state, handed to the frames beside the router, never through it: a route keeps the
// context it was opened with, so an unread count that loaded after the page showed only on the next
// one, and running the routes again for each count would send the page back to its top.

const TopBarContext = createContext<TopBarState>({ unreadMail: 0, next: null });

/** Hands every frame below the top bar's state as it now stands. */
export function TopBarProvider({ held, children }: { held: TopBarState; children: ReactNode }) {
  return <TopBarContext.Provider value={held}>{children}</TopBarContext.Provider>;
}

/** The top bar's state as it now stands. */
export const useTopBar = (): TopBarState => useContext(TopBarContext);
