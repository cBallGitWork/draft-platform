// The live app with Convex Auth's real provider and Convex's real client, only the socket faked,
// so a second redeem of a link's code by the provider itself would show (liveApp.tsx says why).

import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { silenceConsoleError } from "../../support/console.setup";
import { LiveApp, takeLinkCode } from "../../../src/app/liveApp";
import { convexAuthKey } from "../../../src/app/sharedSession";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { linkProblemWords, signInWords } from "../../../src/signIn/words";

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

/** The args of each auth:signIn asked over HTTP, as Convex's HTTP client sends them. */
type SignInArgs = { params?: { code: string }; refreshToken?: string };
const signInArgsOf = (init: RequestInit | undefined): SignInArgs => (JSON.parse(String(init?.body)) as { args: SignInArgs[] }).args[0]!;
/** Convex's HTTP answer to an action. */
const actionAnswer = (value: unknown) => Response.json({ status: "success", value, logLines: [] });

test("opened from a link, with Convex Auth's real provider, the code is redeemed once", async () => {
  fakeConvexSocket();
  const asked = vi.fn(async (_url: string, init?: RequestInit) => actionAnswer({ tokens: signInArgsOf(init).params ? NEW_SESSION : null }));
  vi.stubGlobal("fetch", asked);
  window.history.replaceState(null, "", "/?code=link-code");

  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );
  await vi.waitFor(() => expect(asked).toHaveBeenCalled());
  await act(() => new Promise((resolve) => setTimeout(resolve, SECOND_REDEEM_WAIT_MS)));

  const redeems = asked.mock.calls.map(([, init]) => signInArgsOf(init)).filter((args) => args.params !== undefined);
  expect(redeems).toEqual([{ params: { code: "link-code" } }]);
});

/** Where Convex Auth keeps a session's `part` for CONVEX_URL. */
const authKey = (part: "JWT" | "RefreshToken") => convexAuthKey(CONVEX_URL, part);
/** How long the made-up server takes to say an old session has ended. */
const RENEWAL_MS = 100;
const NEW_SESSION = { token: "new-token", refreshToken: "new-refresh" };

/** A Convex that holds only NEW_SESSION: its socket refuses any other token, and over HTTP it signs
 *  a link's code in and, asked to renew an ended session, as the browser does, answers with none. */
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
    }
    // The client waits for a close before it renews a session, and a call still in flight is lost.
    close() {
      setTimeout(() => this.onclose?.({ code: 1000, reason: "", wasClean: true }));
    }
  }
  vi.stubGlobal("WebSocket", FakeWebSocket);
  const asked = vi.fn(async (_url: string, init?: RequestInit) => {
    if (signInArgsOf(init).params) return actionAnswer({ tokens: NEW_SESSION });
    await new Promise((resolve) => setTimeout(resolve, RENEWAL_MS));
    return actionAnswer({ tokens: null });
  });
  vi.stubGlobal("fetch", asked);
  return { renewals: () => asked.mock.calls.filter(([, init]) => signInArgsOf(init).refreshToken !== undefined).length };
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
  // The link is redeemed before the old session is read, so it is never renewed (#4628).
  expect(renewals()).toBe(0);
});

/** Bob signed in at work, and the session a link sent to his home email signs in. */
/** A token shaped as Convex Auth's: a JWT whose `sub` is the user's id and the session's. */
function tokenOf(userId: string, sessionId: string, issuedAt: number): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${part({ alg: "RS256" })}.${part({ sub: `${userId}|${sessionId}`, iat: issuedAt })}.signature`;
}
const WORK_SESSION = { token: tokenOf("work-user", "work-session", 1), refreshToken: "work-refresh", email: "bob@work.example.com" };
const HOME_SESSION = { token: tokenOf("home-user", "home-session", 1), refreshToken: "home-refresh", email: "bob@home.example.com" };
/** The work session renewed: the same person, a new token. */
const WORK_RENEWED = { ...WORK_SESSION, token: tokenOf("work-user", "work-session", 2), refreshToken: "work-refresh-2" };
/** Long enough after the link is redeemed for the work session's renewal, out as it was, to land. */
const LATE_RENEWAL_MS = 150;

/** A server version's timestamp as Convex's socket sends it: a u64, little-endian, in base64. */
function tsOf(n: number): string {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(n), true);
  return btoa(String.fromCharCode(...bytes));
}

type ClientMessage = Sent & { value?: string; baseVersion?: number; newVersion?: number; modifications?: { type: string; queryId: number; udfPath: string }[] };

/** A Convex that holds both of Bob's sessions: its socket takes either token and answers
 *  signIn/account:signedInAs for whoever it last took, and over HTTP it signs the link's code in as
 *  HOME_SESSION, and renews WORK_SESSION late, as a renewal already out when the link was redeemed would. */
function convexWithBothSessions(): { authenticated: string[] } {
  const authenticated: string[] = [];
  class FakeWebSocket {
    onopen: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose = null;
    onerror = null;
    version = { querySet: 0, identity: 0, ts: 0 };
    signedInAs = new Set<number>();
    email: string | null = null;
    constructor() {
      setTimeout(() => this.onopen?.({ type: "open" }));
    }
    /** Moves the server's version on, answering signedInAs for `queryIds`. */
    move(next: { querySet?: number; identity?: number }, queryIds: Iterable<number>) {
      const startVersion = { ...this.version, ts: tsOf(this.version.ts) };
      this.version = { ...this.version, ...next, ts: this.version.ts + 1 };
      const account = this.email && { email: this.email, displayName: "Bob", emailsOff: [], isAdmin: false, inLeague: false, leagues: [], switchableLeagueIds: [], currentLeagueId: null };
      const modifications = [...queryIds].map((queryId) => ({ type: "QueryUpdated", queryId, value: account, logLines: [], journal: null }));
      const message = { type: "Transition", startVersion, endVersion: { ...this.version, ts: tsOf(this.version.ts) }, modifications };
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }));
    }
    send(data: string) {
      const message = JSON.parse(data) as ClientMessage;
      if (message.type === "Authenticate" && message.value !== undefined) {
        authenticated.push(message.value);
        this.email = [WORK_SESSION, WORK_RENEWED, HOME_SESSION].find((session) => session.token === message.value)?.email ?? null;
        this.move({ identity: message.baseVersion! + 1 }, this.signedInAs);
      }
      if (message.type === "ModifyQuerySet") {
        const added = (message.modifications ?? []).filter((each) => each.type === "Add" && each.udfPath === "signIn/account:signedInAs");
        for (const each of added) this.signedInAs.add(each.queryId);
        this.move({ querySet: message.newVersion! }, added.map((each) => each.queryId));
      }
    }
    close() {}
  }
  vi.stubGlobal("WebSocket", FakeWebSocket);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const args = signInArgsOf(init);
      if (args.params) return actionAnswer({ tokens: HOME_SESSION });
      const work = args.refreshToken === WORK_SESSION.refreshToken;
      if (work) await new Promise((resolve) => setTimeout(resolve, LATE_RENEWAL_MS));
      return actionAnswer({ tokens: work ? WORK_SESSION : HOME_SESSION });
    }),
  );
  return { authenticated };
}

test("S13.20 #4628: a link sent to another email, opened while signed in, signs the whole tab in as the link's person, and the old session's renewal never takes it back", async () => {
  const { authenticated } = convexWithBothSessions();
  window.localStorage.setItem(authKey("JWT"), WORK_SESSION.token);
  window.localStorage.setItem(authKey("RefreshToken"), WORK_SESSION.refreshToken);
  window.history.replaceState(null, "", "/?code=link-code");

  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );
  await waitFor(() => expect(document.body.textContent).toContain(HOME_SESSION.email));
  await act(() => new Promise((resolve) => setTimeout(resolve, 2 * LATE_RENEWAL_MS)));

  expect(authenticated.length).toBeGreaterThan(0);
  expect(new Set(authenticated)).toEqual(new Set([HOME_SESSION.token]));
  expect(document.body.textContent).not.toContain(WORK_SESSION.email);
  expect([window.localStorage.getItem(authKey("JWT")), window.localStorage.getItem(authKey("RefreshToken"))]).toEqual([HOME_SESSION.token, HOME_SESSION.refreshToken]);
});

test.each([
  ["S02.7 #4682", "is used or expired, ends the session held before it", async () => actionAnswer({ tokens: null }), "expired" as const, null],
  ["S02.8 #4698", "can't be checked, leaves the manager signed in", async () => Promise.reject(new Error("network down")), "unchecked" as const, WORK_SESSION],
])("%s: with the real provider, an invite's link that %s, and shows the sign-in page saying so", async (_, _what, redeem, problem, kept) => {
  convexWithBothSessions();
  // The work session is live and renews; only the link's code fails.
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (signInArgsOf(init).params ? redeem() : actionAnswer({ tokens: WORK_SESSION }))));
  silenceConsoleError();
  window.localStorage.setItem(authKey("JWT"), WORK_SESSION.token);
  window.localStorage.setItem(authKey("RefreshToken"), WORK_SESSION.refreshToken);
  window.history.replaceState(null, "", "/invited/the-invite?code=dead");

  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );

  expect((await screen.findByRole("alert")).textContent).toBe(linkProblemWords[problem]);
  expect(window.location.pathname).toBe(SIGN_IN_PATH);
  expect(screen.getByRole("button", { name: signInWords.send })).toBeTruthy();
  expect(window.localStorage.getItem(authKey("RefreshToken"))).toBe(kept?.refreshToken ?? null);
});

/** Another tab keeps `session` in the store all tabs share, as Convex Auth and liveApp.tsx's
 *  keepSession do, and this tab hears of it, as a browser tells every other tab. */
function keptInAnotherTab(session: { token: string; refreshToken: string }) {
  const oldValue = window.localStorage.getItem(authKey("JWT"));
  window.localStorage.setItem(authKey("JWT"), session.token);
  window.localStorage.setItem(authKey("RefreshToken"), session.refreshToken);
  window.dispatchEvent(new StorageEvent("storage", { key: authKey("JWT"), oldValue, newValue: session.token, storageArea: window.localStorage }));
}

/** The app opened as Bob at work, from the session the browser already holds. */
async function openedAtWork(): Promise<{ authenticated: string[] }> {
  const convex = convexWithBothSessions();
  window.localStorage.setItem(authKey("JWT"), WORK_SESSION.token);
  window.localStorage.setItem(authKey("RefreshToken"), WORK_SESSION.refreshToken);
  window.history.replaceState(null, "", "/");
  render(
    <StrictMode>
      <LiveApp linkCode={null} />
    </StrictMode>,
  );
  await waitFor(() => expect(document.body.textContent).toContain(WORK_SESSION.email));
  return convex;
}

test("S02.3 #4685: another tab signing in as someone else moves this tab to them at once, never at its next renewal", async () => {
  const { authenticated } = await openedAtWork();

  act(() => keptInAnotherTab(HOME_SESSION));

  await waitFor(() => expect(document.body.textContent).toContain(HOME_SESSION.email));
  expect(authenticated.at(-1)).toBe(HOME_SESSION.token);
  expect(document.body.textContent).not.toContain(WORK_SESSION.email);
});

test("S02.3 #4685: the same person's session renewed in another tab restarts nothing in this one", async () => {
  const { authenticated } = await openedAtWork();
  const before = authenticated.length;

  act(() => keptInAnotherTab(WORK_RENEWED));
  await act(() => new Promise((resolve) => setTimeout(resolve, SECOND_REDEEM_WAIT_MS)));

  expect(authenticated.length).toBe(before);
  expect(document.body.textContent).toContain(WORK_SESSION.email);
});
