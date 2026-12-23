// Signing in as a test league's bot (spec/20 S20.28; #3088), with Convex Auth's real provider and
// Convex's real client, only the socket faked: which store the session is kept in, and what a
// refused token leaves behind.

import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { TEST_MANAGER_PROVIDER } from "../../../convex/signIn/testManagerProvider";
import { LiveApp } from "../../../src/app/liveApp";
import { takeTestSignIn, TEST_MANAGER_TAB, TEST_SIGN_IN_FAILED_LOG } from "../../../src/app/testSignIn";
import { testSignInAddress } from "../../../src/signIn/paths";
import { testSignInFailedWords, waitingWords } from "../../../src/signIn/words";
import { silenceConsoleError } from "../../support/console.setup";

type Action = { type: string; requestId: number; args?: unknown[] };
/** What the fake server makes of a sign-in: its tokens, none, or a failure. */
type Answer = { tokens: { token: string; refreshToken: string } | null } | "fails";

const BOTS = { token: "bots-token", refreshToken: "bots-refresh" };
const CONVEX_URL = "https://happy-otter-123.convex.cloud";
/** Where Convex Auth keeps a session's `part` for this server. */
const authKey = (part: "JWT" | "RefreshToken") => `__convexAuth${part}_${CONVEX_URL.replace(/[^a-z0-9]/g, "")}`;
/** The admin's own session, in the store every tab shares. */
const ADMINS = { [authKey("JWT")]: "admins-token", [authKey("RefreshToken")]: "admins-refresh" };

/** A socket to Convex that answers each test sign-in with `answer`, and nothing else: the ones asked. */
function answeringSocket(answer: Answer): Action[] {
  const asked: Action[] = [];
  vi.stubGlobal(
    "WebSocket",
    class {
      onopen: ((event: unknown) => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onclose = null;
      onerror = null;
      constructor() {
        setTimeout(() => this.onopen?.({ type: "open" }));
      }
      send(data: string) {
        const message = JSON.parse(data) as Action;
        if (message.type !== "Action" || !data.includes(TEST_MANAGER_PROVIDER)) return;
        asked.push(message);
        const reply = answer === "fails" ? { success: false, result: "Server Error" } : { success: true, result: answer };
        setTimeout(() => this.onmessage?.({ data: JSON.stringify({ type: "ActionResponse", requestId: message.requestId, logLines: [], ...reply }) }));
      }
      close() {}
    },
  );
  return asked;
}

const keptIn = (store: Storage) => Object.fromEntries(Object.keys(store).map((key) => [key, store.getItem(key)]));

beforeEach(() => {
  vi.stubEnv("VITE_CONVEX_URL", CONVEX_URL);
  window.sessionStorage.clear();
  window.localStorage.clear();
  for (const [key, value] of Object.entries(ADMINS)) window.localStorage.setItem(key, value);
});

/** Opens the app at `address`, as main.tsx does, in React's development checks. */
function openAt(address: string) {
  window.history.replaceState(null, "", address);
  const testToken = takeTestSignIn();
  return render(
    <StrictMode>
      <LiveApp linkCode={null} testToken={testToken} />
    </StrictMode>,
  );
}
/** Waits until the token has been tried, so the app is showing. */
const tried = () => vi.waitFor(() => expect(screen.queryByText(waitingWords.checkingLink)).toBeNull());

test("S20.28: the token leaves the address before the app mounts, and any other hash stays", () => {
  window.history.replaceState(null, "", testSignInAddress("a-token"));
  expect(takeTestSignIn()).toBe("a-token");
  expect(window.location.href).not.toContain("a-token");
  expect(window.location.hash).toBe("");

  window.history.replaceState(null, "", "/guide#roles");
  expect(takeTestSignIn()).toBeNull();
  expect(window.location.hash).toBe("#roles");
});

test("S20.28: the bot's session is kept in his tab alone, and the admin's stays as it was", async () => {
  const asked = answeringSocket({ tokens: BOTS });
  openAt(testSignInAddress("a-token"));
  await tried();

  expect(asked.map(({ args }) => args)).toEqual([[{ provider: TEST_MANAGER_PROVIDER, params: { token: "a-token" } }]]);
  expect(keptIn(window.sessionStorage)).toEqual({ [authKey("JWT")]: BOTS.token, [authKey("RefreshToken")]: BOTS.refreshToken, [TEST_MANAGER_TAB]: expect.any(String) });
  expect(keptIn(window.localStorage)).toEqual(ADMINS);
  expect(screen.queryByText(testSignInFailedWords)).toBeNull();
});

test("S20.28: a reload of the bot's tab keeps him, as the tab's own store is read again", async () => {
  answeringSocket({ tokens: BOTS });
  const { unmount } = openAt(testSignInAddress("a-token"));
  await tried();
  unmount();
  const read = vi.spyOn(Storage.prototype, "getItem");
  openAt("/");

  const readFrom = read.mock.contexts.filter((_, index) => read.mock.calls[index]![0] === authKey("JWT"));
  expect(readFrom.length).toBeGreaterThan(0);
  expect(readFrom.every((store) => store === window.sessionStorage)).toBe(true);
});

test("S20.28: a refused token, as every one is on the live site, changes nothing kept and says so", async () => {
  answeringSocket({ tokens: null });
  openAt(testSignInAddress("junk"));
  await tried();

  expect(await screen.findByText(testSignInFailedWords)).toBeTruthy();
  expect(keptIn(window.localStorage)).toEqual(ADMINS);
  expect(keptIn(window.sessionStorage)).toEqual({});
});

test("S20.28: a refused token in a bot's tab drops its mark, so the tab is an ordinary one again", async () => {
  window.sessionStorage.setItem(TEST_MANAGER_TAB, "on");
  answeringSocket({ tokens: null });
  openAt(testSignInAddress("used"));
  await tried();

  expect(keptIn(window.sessionStorage)).toEqual({});
  expect(keptIn(window.localStorage)).toEqual(ADMINS);
});

test("S20.28: a sign-in the server fails is logged, and leaves the tab an ordinary one", async () => {
  const logged = silenceConsoleError();
  answeringSocket("fails");
  openAt(testSignInAddress("a-token"));
  await tried();

  expect(await screen.findByText(testSignInFailedWords)).toBeTruthy();
  expect(logged).toHaveBeenCalledWith(TEST_SIGN_IN_FAILED_LOG, expect.any(Error));
  expect(keptIn(window.sessionStorage)).toEqual({});
  expect(keptIn(window.localStorage)).toEqual(ADMINS);
});

test("an ordinary tab keeps its session where every tab reads it", async () => {
  const asked = answeringSocket({ tokens: null });
  await act(async () => openAt("/"));

  expect(asked).toEqual([]);
  expect(keptIn(window.sessionStorage)).toEqual({});
  expect(keptIn(window.localStorage)).toEqual(ADMINS);
});
