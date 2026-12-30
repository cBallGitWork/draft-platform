import { useEffect, useState } from "react";
import { TEST_MANAGER_TAB } from "./testSignIn";

// Convex Auth's session as the browser keeps it: in localStorage, which every tab shares, or in a
// bot's tab that tab's own store (testSignIn.tsx).

/** Where Convex Auth (0.0.96, react/client.tsx) keeps a session's `part` for the deployment at
 *  `url`. liveApp.provider.test.tsx seeds sessions here for the library's real provider to read, so
 *  a library that moves them fails it. */
export function convexAuthKey(url: string, part: "JWT" | "RefreshToken"): string {
  return `__convexAuth${part}_${url.replace(/[^a-zA-Z0-9]/g, "")}`;
}

/** Where Convex Auth reads the tab's session: the tab's own store in a bot's tab, else the browser's. */
function sessionStore(): Storage {
  return isBotTab() ? window.sessionStorage : window.localStorage;
}

function isBotTab(): boolean {
  return window.sessionStorage.getItem(TEST_MANAGER_TAB) !== null;
}

export function keepSession(url: string, tokens: { token: string; refreshToken: string }) {
  const store = sessionStore();
  store.setItem(convexAuthKey(url, "JWT"), tokens.token);
  store.setItem(convexAuthKey(url, "RefreshToken"), tokens.refreshToken);
}

export function forgetSession(url: string) {
  const store = sessionStore();
  store.removeItem(convexAuthKey(url, "JWT"));
  store.removeItem(convexAuthKey(url, "RefreshToken"));
}

/** How many times this tab has started its session afresh because another tab signed someone else
 *  in to the store all tabs share (keepSession, or Convex Auth's own sign-in). Convex Auth hands
 *  this tab the new token, but its live connection stays signed in as the old person until its next
 *  renewal reads the new person's refresh token and moves the tab, unannounced, an hour on (#4685).
 *  The same person's renewal starts nothing, nor does signing out or in, which Convex Auth follows
 *  itself. Off in a bot's tab, whose session is its own. */
export function useSessionsStarted(url: string | null, sharedStore: boolean): number {
  const [started, setStarted] = useState(0);
  useEffect(() => {
    if (url === null || !sharedStore) return;
    const listener = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || event.key !== convexAuthKey(url, "JWT")) return;
      if (event.oldValue === null || event.newValue === null || isBotTab()) return;
      const person = personOf(event.newValue);
      // A token that can't be read could be anyone's, so the tab starts afresh rather than guess.
      if (person === null || person !== personOf(event.oldValue)) setStarted((n) => n + 1);
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [url, sharedStore]);
  return started;
}

/** The user a Convex Auth token signs in: its `sub` is the user's id and the session's, split by
 *  "|" (the library's TOKEN_SUB_CLAIM_DIVIDER); null for a token that can't be read. */
function personOf(token: string): string | null {
  try {
    const payload = token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const { sub } = JSON.parse(atob(payload)) as { sub?: unknown };
    return typeof sub === "string" ? sub.split("|")[0]! : null;
  } catch {
    return null;
  }
}
