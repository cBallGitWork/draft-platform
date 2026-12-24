// A release on an e2e run (tests/e2e/), faked between the page and the throwaway server: Convex's
// websocket passes through Playwright, which, once `release()` is called, answers the open page's
// `release/version:current` with the version after this checkout's (convex/shared/siteVersion.ts),
// as the server does once a release is out (spec/12, S12.13). Loading the page again loads the
// release's code, whose version is the server's again, so from then on the answers pass through as
// they are. Every call the page sends is kept, so a test can say none was a save.

import type { Page, WebSocketRoute } from "@playwright/test";
import { SITE_VERSION } from "../../convex/shared/siteVersion";

/** The server's version query, as Convex names it on the wire. */
const VERSION_QUERY = "release/version:current";

type Modification = { type: string; queryId?: number; udfPath?: string; value?: unknown };
type Message = {
  type: string;
  modifications?: Modification[];
  udfPath?: string;
  endVersion?: unknown;
  chunk?: string;
  totalParts?: number;
};

/** One connection's go-between: what it passes on, and the version answers it changes while `old()`. */
function passThrough(ws: WebSocketRoute, old: () => boolean, mutations: string[]) {
  const versionQueries = new Set<number>();
  let endVersion: unknown;
  let chunks: string[] = [];
  const server = ws.connectToServer();

  ws.onMessage((raw) => {
    const message: Message = JSON.parse(String(raw));
    if (message.type === "Mutation" && message.udfPath) mutations.push(message.udfPath);
    for (const { type, queryId, udfPath } of message.modifications ?? []) {
      if (type === "Add" && udfPath === VERSION_QUERY && queryId !== undefined) versionQueries.add(queryId);
    }
    server.send(raw);
  });

  server.onMessage((raw) => {
    let message: Message = JSON.parse(String(raw));
    // A large transition comes in parts: put together, it is passed on whole, as the page takes either.
    if (message.type === "TransitionChunk") {
      chunks.push(message.chunk!);
      if (chunks.length < message.totalParts!) return;
      message = JSON.parse(chunks.join(""));
      chunks = [];
    } else if (message.type !== "Transition") return ws.send(raw);
    endVersion = message.endVersion;
    if (old()) {
      for (const each of message.modifications ?? []) {
        if (each.type === "QueryUpdated" && versionQueries.has(each.queryId!)) each.value = SITE_VERSION + 1;
      }
    }
    ws.send(JSON.stringify(message));
  });

  /** Tells the page the server's version is the next one, as a transition that moves nothing else. */
  return function sayReleased() {
    if (endVersion === undefined) return;
    const modifications = [...versionQueries].map((queryId) => ({ type: "QueryUpdated", queryId, value: SITE_VERSION + 1, logLines: [], journal: null }));
    ws.send(JSON.stringify({ type: "Transition", startVersion: endVersion, endVersion, modifications }));
  };
}

/** The app's socket to Convex. */
export const SYNC_SOCKET = /\/api\/[^/]+\/sync$/;

/** A faked release on `page`; call before the page first opens the app. */
export async function fakeRelease(page: Page) {
  let oldCode = false;
  const mutations: string[] = [];
  let sayReleased = () => {};
  // A page loaded again has the release's code.
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) oldCode = false;
  });
  await page.routeWebSocket(SYNC_SOCKET, (ws) => {
    sayReleased = passThrough(ws, () => oldCode, mutations); // the page's newest connection
  });

  return {
    /** The release goes out: the page open now reads the server's version as the next one. */
    release() {
      oldCode = true;
      sayReleased();
    },
    /** The server functions the page has called, in order, as `module:function`. */
    mutations: () => [...mutations],
  };
}
