// The live app's wiring to Convex Auth, with Convex's React hooks faked by name: opening the app
// from a link, who it then thinks is signed in, and the reply to asking for a link.

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { StrictMode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { silenceConsoleError } from "../../support/console.setup";
import { yourLeaguesHeading } from "../../support/src/shell.harness";
import { signInToJoinWords } from "../../../src/joining/words";
import { ERROR_PAGE_TITLE, readFailedWords, retryWords, signOutWords } from "../../../src/frame/words";
import { READ_FAILED_LOG } from "../../../src/frame/ReadFailed";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { LINK_CHECK_FAILED_LOG, LiveApp, takeLinkCode } from "../../../src/app/liveApp";
import { convexAuthKey } from "../../../src/app/sharedSession";
import { NO_CONVEX_URL } from "../../../src/shared/words";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { askFailedWords, linkProblemWords, replyWords, signInWords, waitingWords } from "../../../src/signIn/words";

const convex = vi.hoisted(() => ({
  auth: { isLoading: false, isAuthenticated: false },
  /** Set, Convex Auth's session is read from where the browser keeps it, as the real provider does. */
  authFromStore: null as (() => { isLoading: boolean; isAuthenticated: boolean }) | null,
  account: undefined as
    | { email: string; isAdmin: boolean; inLeague: boolean; leagues: []; switchableLeagueIds: []; currentLeagueId: null }
    | null
    | undefined,
  redeem: vi.fn(),
  signOut: vi.fn(async () => {}),
  ask: vi.fn(),
  recordZone: vi.fn(async () => null),
  serverNow: vi.fn(async () => Date.now()),
  unreadFails: null as Error | null,
}));

vi.mock("convex/react", async () => {
  /** A query's fake that gives what `answer` reads, or nothing while it is skipped. */
  const unlessSkipped = (answer: () => unknown) => (args: unknown) => (args === "skip" ? undefined : answer());
  return {
    ...(await import("../../support/src/convexReact.harness")).fakeConvexReact({
      queries: {
        "signIn/account:signedInAs": unlessSkipped(() => convex.account),
        "mail/mail:unreadCount": unlessSkipped(() => {
          if (convex.unreadFails) throw convex.unreadFails;
          return 0;
        }),
        // What the top bar, the leagues page and the patch banner read: no lineup due, no ended
        // invite, no join request waiting, no patch waiting.
        "lineup/lineupDue:isDue": unlessSkipped(() => null),
        "joining/endedInvite:mine": unlessSkipped(() => null),
        "joining/joinRequests:waitingMine": unlessSkipped(() => []),
        "scoring/patchNotes:banner": unlessSkipped(() => null),
        // Every club's colours, for the shirts and club marks: none held, so the file's first.
        "football/clubs/clubKits:all": unlessSkipped(() => undefined),
        // The server's version, still loading, so no new-version bar (newVersion.test.tsx has it).
        "release/version:current": () => undefined,
      },
      mutations: {
        "signIn/timeZone:recordZone": convex.recordZone,
        // The server's time, asked once as the app opens: this machine's own (S04.24).
        "release/serverTime:now": convex.serverNow,
      },
      actions: {
        "signIn/signInLinks:ask": convex.ask,
      },
    }),
    ConvexReactClient: class {
      url: string;
      constructor(url: string) {
        this.url = url;
      }
    },
    useConvexAuth: () => convex.authFromStore?.() ?? convex.auth,
  };
});
vi.mock("@convex-dev/auth/react", () => ({
  ConvexAuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuthActions: () => ({ signOut: convex.signOut }),
}));
// A link's code is redeemed over HTTP, signed in as nobody, before the session is read (#4628).
vi.mock("convex/browser", async (original) => ({
  ...(await original<typeof import("convex/browser")>()),
  ConvexHttpClient: class {
    action(_redeem: unknown, args: unknown) {
      return convex.redeem(args);
    }
  },
}));

/** What redeeming a link answers when it signs in, and when its code is used or expired. */
const signsIn = { tokens: { token: "new-token", refreshToken: "new-refresh" } };
const noSession = { tokens: null };

/** A signed-in manager's account before joining any league. */
const inNoLeague: NonNullable<typeof convex.account> = {
  email: "manager@example.com",
  isAdmin: false,
  inLeague: false,
  leagues: [],
  switchableLeagueIds: [],
  currentLeagueId: null,
};

const CONVEX_URL = "https://deployment.example.com";

beforeEach(() => {
  vi.stubEnv("VITE_CONVEX_URL", CONVEX_URL);
  convex.auth = { isLoading: false, isAuthenticated: false };
  convex.authFromStore = null;
  convex.account = undefined;
  convex.unreadFails = null;
  window.localStorage.clear();
  convex.serverNow.mockImplementation(async () => Date.now());
});
/** Opens the app at `address`, as main.tsx does, in React's development checks. */
function openAt(address: string) {
  window.history.replaceState(null, "", address);
  render(
    <StrictMode>
      <LiveApp linkCode={takeLinkCode()} />
    </StrictMode>,
  );
}

test("a link's code is taken out of the address, leaving the rest of it", () => {
  window.history.replaceState(null, "", "/team?code=link-code&sort=form");

  expect(takeLinkCode()).toBe("link-code");

  expect(`${window.location.pathname}${window.location.search}`).toBe("/team?sort=form");
});

test("opened from a link, the app redeems its code once, though React runs a first effect twice", async () => {
  convex.redeem.mockResolvedValue(signsIn);

  await act(async () => openAt("/?code=link-code"));

  expect(convex.redeem).toHaveBeenCalledOnce();
  expect(convex.redeem).toHaveBeenCalledWith({ params: { code: "link-code" } });
});

test("S13.20 #4578 #4628: a link is checked before the session is read, so the queries are first asked after the invite's join", async () => {
  convex.auth = { isLoading: false, isAuthenticated: true };
  convex.account = inNoLeague;
  let redeemed = (_: unknown) => {};
  convex.redeem.mockImplementation(() => new Promise((resolve) => (redeemed = resolve)));

  await act(async () => openAt("/?code=link-code"));

  expect(screen.getByRole("status").textContent).toBe(waitingWords.checkingLink);
  expect(convex.recordZone).not.toHaveBeenCalled();
  await act(async () => redeemed(signsIn));
  expect(screen.queryByText(waitingWords.checkingLink)).toBeNull();
  expect(convex.recordZone).toHaveBeenCalled();
});

test("opened from a used or expired link, the app shows the sign-in page saying it has expired", async () => {
  convex.redeem.mockResolvedValue(noSession);

  openAt("/?code=used-code");

  expect((await screen.findByRole("alert")).textContent).toBe(linkProblemWords.expired);
  expect(window.location.pathname).toBe(SIGN_IN_PATH);
});

test("an expired link that led to a league's invite link keeps the way back to it (#73)", async () => {
  convex.redeem.mockResolvedValue(noSession);

  openAt("/join/the-token?code=used-code");

  expect((await screen.findByRole("alert")).textContent).toBe(linkProblemWords.expired);
  expect(window.location.pathname).toBe(SIGN_IN_PATH);
  expect(new URLSearchParams(window.location.search).get("join")).toBe("the-token");
  expect(screen.getByText(signInToJoinWords)).toBeTruthy();
});

test("a link that can't be checked says so, and the error is logged", async () => {
  convex.redeem.mockRejectedValue(new Error("network down"));
  const logged = silenceConsoleError();

  openAt("/?code=some-code");

  expect((await screen.findByRole("alert")).textContent).toBe(linkProblemWords.unchecked);
  expect(logged).toHaveBeenCalledWith(LINK_CHECK_FAILED_LOG,expect.any(Error));
});

test("LG-023 S02.2: a link opened while the server can't be reached says so, and opened again once it can, it still signs in", async () => {
  convex.redeem.mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce(signsIn);
  silenceConsoleError();
  openAt("/?code=fresh-code");
  expect((await screen.findByRole("alert")).textContent).toBe(linkProblemWords.unchecked);
  cleanup();

  await act(async () => openAt("/?code=fresh-code"));

  expect(convex.redeem).toHaveBeenNthCalledWith(2, { params: { code: "fresh-code" } });
  expect(screen.queryByText(linkProblemWords.unchecked)).toBeNull();
});

test.each([
  ["is used or expired", async () => noSession, linkProblemWords.expired],
  ["can't be checked", async () => Promise.reject(new Error("network down")), linkProblemWords.unchecked],
])("S02.7 #4682: an invite's link that %s, opened while signed in, shows the sign-in page saying so, to send a new one", async (_, redeem, words) => {
  const held = convexAuthKey(CONVEX_URL, "JWT");
  window.localStorage.setItem(held, "ann-token");
  convex.authFromStore = () => ({ isLoading: false, isAuthenticated: window.localStorage.getItem(held) !== null });
  convex.account = inNoLeague;
  convex.redeem.mockImplementation(redeem);
  silenceConsoleError();

  openAt("/invited/the-invite?code=dead");

  expect((await screen.findByRole("alert")).textContent).toBe(words);
  expect(window.location.pathname).toBe(SIGN_IN_PATH);
  expect(screen.getByRole("button", { name: signInWords.send })).toBeTruthy();
});

test("signed in, in no league, the app opens on the leagues page", async () => {
  convex.auth = { isLoading: false, isAuthenticated: true };
  convex.account = inNoLeague;

  openAt("/");

  expect(await yourLeaguesHeading()).toBeTruthy();
  expect(window.location.pathname).toBe(LEAGUES_PATH);
  // The browser's zone is kept each time the app opens signed in (#442); the tests run in London's.
  expect(convex.recordZone).toHaveBeenCalledWith({ zone: "Europe/London" });
});

const notInLeague = "You're not in this league.";
const serverDown = new Error("server down");

// Never the server's words, even for a refusal (spec/12, The frame).
test.each([
  ["a failure", serverDown],
  ["a refusal", new ConvexError(notInLeague)],
])("a query failing above the pages, for %s, says so in plain words, logs it, and offers Retry", async (_, error) => {
  convex.auth = { isLoading: false, isAuthenticated: true };
  convex.account = inNoLeague;
  convex.unreadFails = error;
  const logged = silenceConsoleError();

  openAt("/");

  expect(await screen.findByRole("heading", { level: 1, name: ERROR_PAGE_TITLE })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(readFailedWords);
  expect(screen.getByRole("button", { name: retryWords })).toBeTruthy();
  expect(logged).toHaveBeenCalledWith(READ_FAILED_LOG, error);
});

test("Retry above the pages reads again, and shows the app once the read succeeds", async () => {
  convex.auth = { isLoading: false, isAuthenticated: true };
  convex.account = inNoLeague;
  convex.unreadFails = serverDown;
  silenceConsoleError();

  openAt("/");
  const retry = await screen.findByRole("button", { name: retryWords });
  convex.unreadFails = null;
  await userEvent.click(retry);

  expect(await yourLeaguesHeading()).toBeTruthy();
  expect(screen.queryByRole("heading", { name: ERROR_PAGE_TITLE })).toBeNull();
});

test("a query failing above the pages offers Sign out, which leaves for the sign-in page", async () => {
  convex.auth = { isLoading: false, isAuthenticated: true };
  convex.account = inNoLeague;
  convex.unreadFails = serverDown;
  convex.signOut.mockImplementationOnce(async () => {
    convex.auth = { isLoading: false, isAuthenticated: false };
  });
  silenceConsoleError();

  openAt("/");
  await userEvent.click(await screen.findByRole("button", { name: signOutWords }));

  expect(convex.signOut).toHaveBeenCalledOnce();
  expect(await screen.findByRole("textbox", { name: signInWords.emailLabel })).toBeTruthy();
  expect(window.location.pathname).toBe(SIGN_IN_PATH);
});

test("without VITE_CONVEX_URL, the app says so on the page rather than showing nothing", () => {
  vi.stubEnv("VITE_CONVEX_URL", "");

  openAt("/");

  expect(screen.getByRole("alert").textContent).toBe(NO_CONVEX_URL);
});

test("while Convex Auth is still finding the session, the app says it is connecting", () => {
  convex.auth = { isLoading: true, isAuthenticated: false };

  openAt("/");

  expect(screen.getByRole("status").textContent).toBe(waitingWords.connecting);
});

test.each([
  ["Convex's reply", async () => "tryLater", replyWords.tryLater],
  ["that it failed, when Convex couldn't answer", async () => Promise.reject(new Error("offline")), askFailedWords],
])("asking for a link shows %s in words", async (_, answer, words) => {
  convex.ask.mockImplementation(answer);
  silenceConsoleError();
  openAt(SIGN_IN_PATH);

  await userEvent.type(await screen.findByRole("textbox", { name: signInWords.emailLabel }), "craig@example.com");
  await userEvent.click(screen.getByRole("button", { name: signInWords.send }));

  expect((await screen.findByRole("status")).textContent).toBe(words);
  expect(convex.ask).toHaveBeenCalledWith({ email: "craig@example.com" });
});
