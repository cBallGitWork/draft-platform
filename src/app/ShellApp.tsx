import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TopBarProvider } from "../frame/topBar/heldTopBar";
import type { TopBarState } from "../frame/topBar/topBarState";
import { createShellRouter, type ShellContext } from "../routes/router";
import { KeptViewsProvider } from "../shared/keptView";
import { KeptOffersProvider } from "../trades/keptOffer";

/** The app's screens for a session. When the session changes (signed in, or out), the routes'
 *  guards run again, so a signed-out visitor is sent to the sign-in page from wherever they were.
 *  The top bar's state goes beside the router (heldTopBar.tsx), so it shows as soon as it changes. */
export function ShellApp({ history, topBar, ...context }: ShellContext & { topBar: TopBarState; history?: RouterHistory }) {
  const [router] = useState(() => createShellRouter(context, history));
  const { session } = context;
  useEffect(() => {
    void router.invalidate();
  }, [router, session]);
  return (
    <TopBarProvider held={topBar}>
      <KeptOffersProvider>
        <KeptViewsProvider>
          <RouterProvider router={router} context={context} />
        </KeptViewsProvider>
      </KeptOffersProvider>
    </TopBarProvider>
  );
}
