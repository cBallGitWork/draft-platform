import { useAuthActions } from "@convex-dev/auth/react";
import { ConvexReactClient, useAction, useConvex, useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexHttpClient } from "convex/browser";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { browserZone } from "../../convex/shared/moments";
import { useLiveAdmin } from "../admin/liveAdmin";
import { liveDraft } from "../draft/liveDraft";
import { liveTrades } from "../trades/liveTrades";
import { useLiveFeedback } from "../feedback/liveFeedback";
import { useLivePatches } from "../patches/livePatches";
import { Loading } from "../ui/Panel";
import { NewVersionBar, NewVersionWatch } from "../frame/NewVersionBar";
import { ReadFailed } from "../frame/ReadFailed";
import { onReconnect, syncServerTime } from "../shared/serverClock";
import { SignOut } from "../frame/topBar/SignOut";
import { useLiveTopBar } from "../frame/topBar/liveTopBar";
import type { AuthActions, Session } from "../signIn/seam";
import { liveGameweeks } from "../gameweeks/liveGameweeks";
import { liveGuide } from "../guide/liveGuide";
import { liveHome } from "../home/liveHome";
import { liveCompetition } from "../competition/liveCompetition";
import { useLiveJoining } from "../joining/liveJoining";
import { joinTokenAt } from "../joining/paths";
import { useLiveLeagues } from "../leagues/liveLeagues";
import { useTabLeague } from "../leagues/tabLeague";
import { useLiveMail } from "../mail/liveMail";
import { liveMatchup } from "../matchup/liveMatchup";
import { liveMyTeam } from "../myTeam/liveMyTeam";
import { useLiveLeagueSettings } from "../leagueSettings/liveSettings";
import { useLiveScoring } from "../scoring/liveScoring";
import { livePlayerCard } from "../playerCard/livePlayerCard";
import { liveScouting } from "../scouting/liveScouting";
import { useLiveSquads } from "../squads/liveSquads";
import { liveTable } from "../table/liveTable";
import { answerOf, refusalOf } from "../shared/refusal";
import { deleteFailedWords, emailChangeFailedWords, nameChangeFailedWords, switchFailedWords } from "../account/words";
import { ClubColoursProvider } from "../ui/clubColours";
import { ShellApp } from "./ShellApp";
import { SessionProvider, TEST_MANAGER_TAB } from "./testSignIn";
import { LINK_CODE_PARAM, signInAddress, signInSearchFor } from "../signIn/paths";
import { LANDING_PATH } from "../routes/root";
import { askFailedWords, replyWords, waitingWords, type LinkProblem } from "../signIn/words";
import { NO_CONVEX_URL } from "../shared/words";

// The app signed in for real: Convex Auth's session (convex/auth.ts), the email links asked for
// through signIn/signInLinks:ask, and a link's code redeemed when the app is opened from one.

/** What the log says, before the error, when the browser's time zone couldn't be kept (#442). */
const ZONE_FAILED_LOG = "Keeping this browser's time zone failed:";
/** What the log says, before the error, when a sign-in link's code couldn't be checked. */
export const LINK_CHECK_FAILED_LOG = "Checking a sign-in link failed:";

/** The code a sign-in link opened the app with, taken out of the address so a reload or a
 *  bookmark can't carry it. */
export function takeLinkCode(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get(LINK_CODE_PARAM);
  if (code === null) return null;
  url.searchParams.delete(LINK_CODE_PARAM);
  window.history.replaceState(null, "", url);
  return code;
}

/** The app, opened with the code of a sign-in link or, on staging, the token of a test league's bot
 *  (testSignIn.tsx), each already taken out of the address. */
export function LiveApp({ linkCode, testToken = null }: { linkCode: string | null; testToken?: string | null }) {
  const [client] = useState(() => {
    const url: string | undefined = import.meta.env.VITE_CONVEX_URL;
    return url ? new ConvexReactClient(url) : null;
  });
  const [checkingLink, setCheckingLink] = useState(linkCode !== null);
  const linkChecked = useCallback(() => setCheckingLink(false), []);
  if (!client) {
    return (
      <p role="alert" className="p-2 text-event">
        {NO_CONVEX_URL}
      </p>
    );
  }
  // The link's code was taken out of the address before this mounted, and Convex Auth's own reading
  // of the address is off (SessionProvider): a code works once, so a second redeem would turn a good
  // link into "expired" (liveApp.provider.test.tsx).
  if (checkingLink) return <RedeemLink url={client.url} code={linkCode!} onDone={linkChecked} />;
  return (
    <SessionProvider client={client} testToken={testToken}>
      <LiveNewVersionWatch />
      <LiveServerTime />
      <NewVersionBar />
      <ShellFailed>
        <LiveShell />
      </ShellFailed>
    </SessionProvider>
  );
}

/** Redeems a sign-in link's code before Convex Auth's session is drawn, so the whole tab opens as
 *  the link's person, whoever was signed in before: the session then starts from the link's, and no
 *  renewal of the old one is out to land on top of it. Redeemed over the old session instead, the
 *  connection kept the old account until its next renewal, an hour on (#4628). Once, though React
 *  runs a first effect twice in development. */
function RedeemLink({ url, code, onDone }: { url: string; code: string; onDone: () => void }) {
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void redeemLink(url, code).then((problem) => {
      if (problem) window.history.replaceState(null, "", signInAddressAfter(problem));
      onDone();
    });
  }, [url, code, onDone]);
  return <Loading className="p-2">{waitingWords.checkingLink}</Loading>;
}

/** Compares the server's version with this tab's, live, so a release this tab can't work with
 *  shows the bar above it, signed in or not (spec/12, S12.13). */
function LiveNewVersionWatch() {
  return <NewVersionWatch serverVersion={useQuery(api.release.version.current, {})} />;
}

/** Asks the server its time as the tab opens and again after each reconnect, so every countdown
 *  goes by it (S04.24, S05.50). */
function LiveServerTime() {
  const client = useConvex();
  const now = useMutation(api.release.serverTime.now);
  useEffect(() => {
    const sync = () => void syncServerTime(() => now({}));
    sync();
    return onReconnect(client, sync);
  }, [client, now]);
  return null;
}

/** The thrown value is wrapped, as it can itself be null. */
type ShellFailedState = { failed: { error: unknown } | null };

/** What the app shows when something above the router threw, such as a query the top bar reads:
 *  the failed read, and Sign out, as the top bar's isn't there. */
class ShellFailed extends Component<{ children: ReactNode }, ShellFailedState> {
  state: ShellFailedState = { failed: null };

  static getDerivedStateFromError(error: unknown) {
    return { failed: { error } };
  }

  render() {
    if (this.state.failed === null) return this.props.children;
    const drawAfresh = () => this.setState({ failed: null });
    return (
      <ReadFailed error={this.state.failed.error} onRetry={drawAfresh}>
        <SignOutAfresh onSignedOut={drawAfresh} />
      </ReadFailed>
    );
  }
}

/** The top bar's Sign out, for ShellFailed, which has no top bar: once signed out, it shows the
 *  app again, which is then the sign-in page. */
function SignOutAfresh({ onSignedOut }: { onSignedOut: () => void }) {
  const { signOut } = useAuthActions();
  return (
    <SignOut
      onSignOut={async () => {
        await signOut();
        onSignedOut();
      }}
    />
  );
}

function LiveShell() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const ask = useAction(api.signIn.signInLinks.ask);
  const joining = useLiveJoining();
  const admin = useLiveAdmin();
  const squads = useLiveSquads();
  const scoring = useLiveScoring();
  const leagueSettings = useLiveLeagueSettings();
  const feedback = useLiveFeedback();
  const patches = useLivePatches();
  // The tab's own league, never moved by a switch on another device or tab (#4456). A link is
  // redeemed before this reads it, so an invite opens on its league (S13.20, #4578).
  const { account, leagues } = useTabLeague(useQuery(api.signIn.account.signedInAs, isAuthenticated ? {} : "skip"), useLiveLeagues());
  // The top menu's Mail count follows the picked league, as its Mail widget does (#2843).
  const { mail, unreadMail } = useLiveMail(account?.currentLeagueId ?? null);
  const clubColours = useQuery(api.football.clubs.clubKits.all, isAuthenticated ? {} : "skip");
  const recordZone = useMutation(api.signIn.timeZone.recordZone);
  const changeDisplayName = useMutation(api.signIn.displayName.change);
  const switchEmail = useMutation(api.signIn.emailSwitches.switchEmail);
  const deleteAccount = useMutation(api.signIn.deleteAccount.deleteAccount);
  const changeEmail = useAction(api.signIn.emailChange.ask);
  const confirmEmailChange = useMutation(api.signIn.emailChange.confirm);
  const email = account?.email;

  useEffect(() => {
    // Each time the app opens signed in, so the zone follows a manager who travels (#442).
    if (email === undefined) return;
    recordZone({ zone: browserZone() }).catch((error: unknown) => console.error(ZONE_FAILED_LOG, error));
  }, [email, recordZone]);

  const auth = useMemo<AuthActions>(
    () => ({
      requestSignInLink: (email, next) => answerOf(async () => replyWords[await ask({ email, next })], "Asking for a sign-in link", askFailedWords),
      signOut,
      changeDisplayName: (name) => refusalOf(() => changeDisplayName({ name }), "Changing a display name", nameChangeFailedWords),
      switchEmail: (kind, on) => refusalOf(() => switchEmail({ kind, on }), "Switching an email", switchFailedWords),
      deleteAccount: () => refusalOf(() => deleteAccount(), "Deleting an account", deleteFailedWords),
      changeEmail: (email) => refusalOf(() => changeEmail({ email }), "Asking to change an email", emailChangeFailedWords),
      confirmEmailChange: (token) => refusalOf(() => confirmEmailChange({ token }), "Opening a change-email link", emailChangeFailedWords),
    }),
    [ask, signOut, changeDisplayName, switchEmail, deleteAccount, changeEmail, confirmEmailChange],
  );

  const session = useMemo<Session | null>(() => {
    if (isLoading || (isAuthenticated && account === undefined)) return null;
    return isAuthenticated && account ? { signedIn: true, ...account } : { signedIn: false };
  }, [isLoading, isAuthenticated, account]);
  const { topBar, watch: lineupDueWatch } = useLiveTopBar(unreadMail, session?.signedIn ? session.currentLeagueId : null);

  if (!session) return <Loading className="p-2">{waitingWords.connecting}</Loading>;
  return (
    <ClubColoursProvider held={clubColours}>
      {lineupDueWatch}
      <ShellApp session={session} auth={auth} leagues={leagues} mail={mail} joining={joining} topBar={topBar} gameweeks={liveGameweeks} squads={squads} scoring={scoring} leagueSettings={leagueSettings} table={liveTable} scouting={liveScouting} playerCard={livePlayerCard} home={liveHome} myTeam={liveMyTeam} matchup={liveMatchup} competition={liveCompetition} admin={admin} feedback={feedback} patches={patches} draft={liveDraft} trades={liveTrades} guide={liveGuide} />
    </ClubColoursProvider>
  );
}

/** The sign-in page saying what was wrong with a link, and leading back to where the link led: a
 *  league's invite link (#73) or any other address (UI-063). */
function signInAddressAfter(problem: LinkProblem): string {
  const { pathname, search } = window.location;
  return signInAddress({ link: problem, ...signInSearchFor(pathname + search, joinTokenAt(pathname), LANDING_PATH) });
}

/** Redeems a link's code with Convex Auth's sign-in, signed in as nobody, and keeps the session it
 *  gives where the tab's session is read from; says what went wrong if it didn't sign in. Convex
 *  Auth answers a used or expired code with no session when no provider is named (as its own
 *  reading of the address does). A link that didn't sign in ends the session held before it, as
 *  the library's own sign-in did, so the sign-in page can say what was wrong and send a new link:
 *  kept, it sent its person on to where the link led, never told (S02.7, #4682). */
async function redeemLink(url: string, code: string): Promise<LinkProblem | null> {
  try {
    const { tokens } = await new ConvexHttpClient(url).action(api.auth.signIn, { params: { code } });
    if (!tokens) {
      forgetSession(url);
      return "expired";
    }
    keepSession(url, tokens);
    return null;
  } catch (error) {
    console.error(LINK_CHECK_FAILED_LOG, error);
    forgetSession(url);
    return "unchecked";
  }
}

/** Where Convex Auth (0.0.96, react/client.tsx) keeps a session's `part` for the deployment at
 *  `url`. liveApp.provider.test.tsx seeds sessions here for the library's real provider to read, so
 *  a library that moves them fails it. */
export function convexAuthKey(url: string, part: "JWT" | "RefreshToken"): string {
  return `__convexAuth${part}_${url.replace(/[^a-zA-Z0-9]/g, "")}`;
}

/** Where Convex Auth reads the tab's session: the tab's own store in a bot's tab (testSignIn.tsx),
 *  else the browser's. */
function sessionStore(): Storage {
  return window.sessionStorage.getItem(TEST_MANAGER_TAB) === null ? window.localStorage : window.sessionStorage;
}

function keepSession(url: string, tokens: { token: string; refreshToken: string }) {
  const store = sessionStore();
  store.setItem(convexAuthKey(url, "JWT"), tokens.token);
  store.setItem(convexAuthKey(url, "RefreshToken"), tokens.refreshToken);
}

function forgetSession(url: string) {
  const store = sessionStore();
  store.removeItem(convexAuthKey(url, "JWT"));
  store.removeItem(convexAuthKey(url, "RefreshToken"));
}
