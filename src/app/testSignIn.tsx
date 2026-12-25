import { ConvexAuthProvider, useAuthActions } from "@convex-dev/auth/react";
import type { ConvexReactClient } from "convex/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TEST_MANAGER_PROVIDER } from "../../convex/signIn/testManagerProvider";
import { testSignInFailedWords, waitingWords } from "../signIn/words";
import { Loading, Problem } from "../ui/Panel";

// The browser's half of signing in as a test league's bot (spec/20 S20.28;
// convex/signIn/testManager.ts). The admin opens a bot from his dashboard in a new tab, whose
// session is kept in that tab alone (sessionStorage), so every other tab stays signed in as him:
// Convex Auth's own store, localStorage, is one that all tabs share. The tab is marked once it has
// signed in as the bot, so a reload keeps him, and closing it ends it.

/** The mark a bot's tab keeps in its sessionStorage. */
export const TEST_MANAGER_TAB = "test-manager-tab";
/** What the log says, before the error, when signing in as a bot couldn't be asked for. */
export const TEST_SIGN_IN_FAILED_LOG = "Signing in as a test manager failed:";

/** The token a bot's link (signIn/paths.ts `testSignInAddress`) opened the app with, taken out of
 *  the address so a reload or a bookmark can't carry it. */
export function takeTestSignIn(): string | null {
  const url = new URL(window.location.href);
  const token = new URLSearchParams(url.hash.slice(1)).get(TEST_MANAGER_PROVIDER);
  if (token === null) return null;
  url.hash = "";
  window.history.replaceState(null, "", url);
  return token;
}

/** Convex Auth's session for the app: the browser's own, or in a bot's tab that tab's. With a
 *  `testToken`, it is redeemed before the app shows, always in the tab's own store, as a refused
 *  one clears the store it was tried in. One that signs nobody in, as on the live site, leaves the
 *  tab as any other, saying so. */
export function SessionProvider({ client, testToken, children }: { client: ConvexReactClient; testToken: string | null; children: ReactNode }) {
  const [stage, setStage] = useState<"redeeming" | "bot" | "own" | "refused">(() =>
    testToken !== null ? "redeeming" : window.sessionStorage.getItem(TEST_MANAGER_TAB) === null ? "own" : "bot",
  );
  function redeemed(signedIn: boolean) {
    if (signedIn) window.sessionStorage.setItem(TEST_MANAGER_TAB, "on");
    else window.sessionStorage.removeItem(TEST_MANAGER_TAB);
    setStage(signedIn ? "bot" : "refused");
  }
  const inTab = stage === "redeeming" || stage === "bot";
  // Drawn afresh at each stage, so the session is read again from the store it is now in. Convex
  // Auth's own reading of the address is off, as liveApp.tsx redeems a link's code itself.
  return (
    <ConvexAuthProvider key={stage} client={client} shouldHandleCode={false} storage={inTab ? window.sessionStorage : undefined}>
      <Problem problem={stage === "refused" ? testSignInFailedWords : null} />
      {stage === "redeeming" ? <RedeemTestSignIn token={testToken!} onDone={redeemed} /> : children}
    </ConvexAuthProvider>
  );
}

function RedeemTestSignIn({ token, onDone }: { token: string; onDone: (signedIn: boolean) => void }) {
  const { signIn } = useAuthActions();
  const asked = useRef(false);
  useEffect(() => {
    // Once, though React runs a first effect twice in development: a token works only once.
    if (asked.current) return;
    asked.current = true;
    signIn(TEST_MANAGER_PROVIDER, { token }).then(
      ({ signingIn }) => onDone(signingIn),
      (error: unknown) => {
        console.error(TEST_SIGN_IN_FAILED_LOG, error);
        onDone(false);
      },
    );
  }, [signIn, token, onDone]);
  return <Loading className="p-2">{waitingWords.checkingLink}</Loading>;
}
