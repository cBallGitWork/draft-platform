// The live app with Convex Auth's real provider and Convex's real client, only the socket faked,
// so a second redeem of a link's code by the provider itself would show (liveApp.tsx says why).

import { act, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { LiveApp, takeLinkCode } from "../../../src/app/liveApp";

const CONVEX_URL = "https://happy-otter-123.convex.cloud";

type Sent = { type: string; udfPath?: string; args?: unknown[] };

/** Long enough after the first redeem for a second one to have been sent. */
const SECOND_REDEEM_WAIT_MS = 100;

/** A socket to Convex that opens, keeps what the client sends and never answers. */
function fakeConvexSocket(): Sent[] {
  const sent: Sent[] = [];
  class FakeWebSocket {
    onopen: ((event: unknown) => void) | null = null;
    onmessage = null;
    onclose = null;
    onerror = null;
    constructor() {
      setTimeout(() => this.onopen?.({ type: "open" }));
    }
    send(data: string) {
      sent.push(JSON.parse(data));
    }
    close() {}
  }
  vi.stubGlobal("WebSocket", FakeWebSocket);
  return sent;
}

beforeEach(() => {
  vi.stubEnv("VITE_CONVEX_URL", CONVEX_URL);
  window.localStorage.clear();
});

test("opened from a link, with Convex Auth's real provider, the code is redeemed once", async () => {
  const sent = fakeConvexSocket();
  window.history.replaceState(null, "", "/?code=link-code");

  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );
  await vi.waitFor(() => expect(sent.some((message) => message.type === "Action")).toBe(true));
  await act(() => new Promise((resolve) => setTimeout(resolve, SECOND_REDEEM_WAIT_MS)));

  const redeems = sent.filter((message) => message.type === "Action" && message.udfPath === "auth:signIn");
  expect(redeems.map((message) => message.args)).toEqual([[{ params: { code: "link-code" } }]]);
});

/** Where Convex Auth keeps a session's `part` for CONVEX_URL. */
const authKey = (part: "JWT" | "RefreshToken") => `__convexAuth${part}_${CONVEX_URL.replace(/[^a-zA-Z0-9]/g, "")}`;
/** How long the made-up server takes to say an old session has ended. */
const RENEWAL_MS = 100;
const NEW_SESSION = { token: "new-token", refreshToken: "new-refresh" };

/** A Convex that holds only NEW_SESSION: its socket refuses any other token and signs a link's code
 *  in, and asked over HTTP to renew an ended session, as the browser does, it answers with none. */
function convexWhereTheOldSessionEnded(): { renewals: () => number } {
  class FakeWebSocket {
    onopen: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose: ((event: unknown) => void) | null = null;
    onerror = null;
    constructor() {
      setTimeout(() => this.onopen?.({ type: "open" }));
    }
    answer(message: unknown) {
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }));
    }
    send(data: string) {
      const message = JSON.parse(data) as Sent & { value?: string; baseVersion?: number; requestId?: number };
      if (message.type === "Authenticate" && message.value !== undefined && message.value !== NEW_SESSION.token) {
        this.answer({ type: "AuthError", error: "Token expired", baseVersion: message.baseVersion, authUpdateAttempted: true });
      }
      if (message.type === "Action" && message.udfPath === "auth:signIn") {
        this.answer({ type: "ActionResponse", requestId: message.requestId, success: true, result: { tokens: NEW_SESSION }, logLines: [] });
      }
    }
    // The client waits for a close before it renews a session, and a call still in flight is lost.
    close() {
      setTimeout(() => this.onclose?.({ code: 1000, reason: "", wasClean: true }));
    }
  }
  vi.stubGlobal("WebSocket", FakeWebSocket);
  const renew = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, RENEWAL_MS));
    return Response.json({ status: "success", value: { tokens: null }, logLines: [] });
  });
  vi.stubGlobal("fetch", renew);
  return { renewals: () => renew.mock.calls.length };
}

test("a link opened over a session that has ended signs in, and the old one ending never takes the new one with it", async () => {
  const { renewals } = convexWhereTheOldSessionEnded();
  window.localStorage.setItem(authKey("JWT"), "old-token");
  window.localStorage.setItem(authKey("RefreshToken"), "old-refresh");
  window.history.replaceState(null, "", "/?code=link-code");

  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );
  const kept = () => [window.localStorage.getItem(authKey("JWT")), window.localStorage.getItem(authKey("RefreshToken"))];
  await waitFor(() => expect(kept()).toEqual([NEW_SESSION.token, NEW_SESSION.refreshToken]));
  // Long enough for a renewal still out to have come back and wiped it.
  await act(() => new Promise((resolve) => setTimeout(resolve, 2 * RENEWAL_MS)));
  expect(kept()).toEqual([NEW_SESSION.token, NEW_SESSION.refreshToken]);
  expect(renewals()).toBe(1);
});
