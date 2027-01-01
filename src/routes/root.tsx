import { HeadContent, Navigate, Outlet, createRootRouteWithContext, createRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { AdminSeam } from "../admin/seam";
import type { DraftSeam } from "../draft/seam";
import type { AuthActions, Session } from "../signIn/seam";
import { AppFrame } from "../frame/AppFrame";
import { HOME_PATH } from "../frame/menu";
import { ErrorScreen } from "../frame/ErrorScreen";
import { tabTitle } from "../frame/words";
import type { FeedbackSeam } from "../feedback/seam";
import { LeagueSwitcher } from "../frame/topBar/LeagueSwitcher";
import { SignOut } from "../frame/topBar/SignOut";
import { useTopBar } from "../frame/topBar/heldTopBar";
import type { GameweeksSeam } from "../gameweeks/seam";
import type { GuideSeam } from "../guide/seam";
import type { HomeSeam } from "../home/seam";
import { JOIN_ROUTE, joinTokenAt } from "../joining/paths";
import type { JoiningSeam } from "../joining/seam";
import { signInToJoinWords } from "../joining/words";
import { signInWords } from "../signIn/words";
import { LeaguelessFrame } from "../frame/LeaguelessFrame";
import { LEAGUES_PATH } from "../leagues/paths";
import { leagueIn, leagueRunBy } from "../leagues/access";
import type { LeaguesSeam } from "../leagues/seam";
import { rulesPath } from "../leagueSettings/paths";
import type { LeagueSettingsSeam } from "../leagueSettings/seam";
import { RULES_TITLE } from "../leagueSettings/words";
import type { MailSeam } from "../mail/seam";
import type { MatchupSeam } from "../matchup/seam";
import type { MyTeamSeam } from "../myTeam/seam";
import { PatchBanner } from "../patches/PatchBanner";
import { PatchTag } from "../patches/PatchTag";
import type { PatchesSeam } from "../patches/seam";
import type { FrameNotice } from "../ui/pageNotice";
import type { PlayerCardSeam } from "../playerCard/seam";
import type { CompetitionSeam } from "../competition/seam";
import type { ScoringSeam } from "../scoring/seam";
import type { ScoutingSeam } from "../scouting/seam";
import { SIGN_IN_PATH, signInSearchFor, signInSearchOf } from "../signIn/paths";
import { SignInPage } from "../signIn/SignInPage";
import type { SquadsSeam } from "../squads/seam";
import type { TableScreenSeam } from "../table/seam";
import type { TradesSeam } from "../trades/seam";

// The routes' root (src/routes/router.tsx assembles the tree): the context every route reads, the guards,
// sign-in, and the two frames the app's pages hang from, leaguePages.tsx's and frame.tsx's.

// A seam is a top-level useLive* hook holding root state (mail, joining, squads, scoring, league
// settings, admin, leagues, feedback, patches) or a constant object of hooks (gameweeks, table, scouting, player card, home, my team, matchup, Premier League, draft, trades, guide). Each new one needs a
// preview (previewApp.tsx), a live value (liveApp.tsx) and a fake (shell.harness.tsx), and the
// typechecker flags any that's missing.
export type ShellContext = {
  session: Session;
  auth: AuthActions;
  leagues: LeaguesSeam;
  mail: MailSeam;
  joining: JoiningSeam;
  gameweeks: GameweeksSeam;
  squads: SquadsSeam;
  scoring: ScoringSeam;
  leagueSettings: LeagueSettingsSeam;
  table: TableScreenSeam;
  scouting: ScoutingSeam;
  playerCard: PlayerCardSeam;
  home: HomeSeam;
  myTeam: MyTeamSeam;
  matchup: MatchupSeam;
  competition: CompetitionSeam;
  admin: AdminSeam;
  feedback: FeedbackSeam;
  patches: PatchesSeam;
  draft: DraftSeam;
  trades: TradesSeam;
  guide: GuideSeam;
};

/** Where the app opens: the guards below send each visitor on from here. */
export const LANDING_PATH = "/";

/** A player's or a match's code in an address: FPL's codes are whole numbers. */
export const CODE_DIGITS = /^\d+$/;

// Any address nobody knows goes back to `/`, which the guards below send on: to the sign-in page
// for a visitor, to their leagues for someone in none, to My team for a manager. So a visitor only
// ever sees the sign-in page (spec/12).
export const rootRoute = createRootRouteWithContext<ShellContext>()({
  component: function Root() {
    return (
      <>
        <HeadContent />
        <Outlet />
      </>
    );
  },
  notFoundComponent: () => <Navigate to={LANDING_PATH} replace />,
});

/** A route's `head`: the browser tab names the page (UI-184), never only the product. */
export const titled = (page: string) => () => ({ meta: [{ title: tabTitle(page) }] });

/** The scoring notice, as a page's tag and as the strip of a page with no room for it. */
const scoringNotice = (seam: PatchesSeam): FrameNotice => ({ tag: (look) => <PatchTag seam={seam} {...look} />, strip: <PatchBanner seam={seam} /> });

/** The app's frame for someone in a league: the menu, its Rules opening the league's rules, read-only
 *  (S03.12), the top bar and the league switcher. */
function LeagueFrame({ context: { session, auth, leagues, patches, draft } }: { context: ShellContext }) {
  const topBar = useTopBar();
  const leagueSwitcher = <LeagueSwitcher session={session} switchLeague={leagues.switchLeague} leaveLeague={leagues.leaveLeague} />;
  const notice = scoringNotice(patches);
  if (!(session.signedIn && session.currentLeagueId !== null)) {
    return <AppFrame topBar={topBar} onSignOut={auth.signOut} leagueSwitcher={leagueSwitcher} notice={notice} draftInMenu={false} rules={null} />;
  }
  return (
    <DraftMenuFrame
      leagueId={session.currentLeagueId}
      draft={draft}
      topBar={topBar}
      onSignOut={auth.signOut}
      leagueSwitcher={leagueSwitcher}
      notice={notice}
      runsLeague={runsCurrentLeague(session)}
      rules={{ path: rulesPath(session.currentLeagueId), label: RULES_TITLE }}
    />
  );
}

/** The frame in a league, its menu holding the draft room while the league says it is there; not
 *  while that answer loads. */
function DraftMenuFrame({ leagueId, draft, ...frame }: { leagueId: Id<"leagues">; draft: DraftSeam } & Omit<ComponentProps<typeof AppFrame>, "draftInMenu">) {
  return <AppFrame {...frame} draftInMenu={draft.useInMenu(leagueId) === true} />;
}

/** What a frame shows when drawing the frame itself threw, such as the league switcher finding the
 *  app in a league that isn't one of theirs (#207): the error page, with Sign out, as the top bar's
 *  isn't there, and "Your leagues" may well throw the same way. */
function FrameFailed(failed: ErrorComponentProps) {
  const { auth } = rootRoute.useRouteContext();
  return (
    <ErrorScreen {...failed}>
      <SignOut onSignOut={auth.signOut} />
    </ErrorScreen>
  );
}

// The guards on a page for the admin alone, on a league's page for whoever runs it, and on one for
// anyone in it: anyone else is sent back to their leagues.
export const adminOnly = ({ context }: { context: ShellContext }) => {
  if (!(context.session.signedIn && context.session.isAdmin)) throw redirect({ to: LEAGUES_PATH });
};
export const runnersOnly = ({ context, params }: { context: ShellContext; params: { leagueId: string } }) => {
  if (!leagueRunBy(context.session, params.leagueId)) throw redirect({ to: LEAGUES_PATH });
};
/** Whether the person runs the league the app is in: the Commissioner section is theirs (S12.18). */
const runsCurrentLeague = (session: Session) => session.signedIn && session.currentLeagueId !== null && leagueRunBy(session, session.currentLeagueId) !== undefined;
/** The guard on the Commissioner section's pages: anyone who doesn't run the league goes to its Home. */
export const currentRunnersOnly = ({ context }: { context: ShellContext }) => {
  if (!runsCurrentLeague(context.session)) throw redirect({ to: HOME_PATH });
};
export const membersOnly = ({ context, params }: { context: ShellContext; params: { leagueId: string } }) => {
  if (!leagueIn(context.session, params.leagueId)) throw redirect({ to: LEAGUES_PATH });
};

/** A signed-out visitor sent to sign in from the address they opened, which their link leads back
 *  to (UI-063, UI-064). */
const toSignIn = (location: { pathname: string; href: string }) =>
  redirect({ to: SIGN_IN_PATH, search: signInSearchFor(location.href, joinTokenAt(location.pathname), LANDING_PATH) });

export const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SIGN_IN_PATH,
  head: titled(signInWords.title),
  validateSearch: signInSearchOf,
  beforeLoad: ({ context, search }) => {
    // A link that couldn't be checked says so to a manager still signed in, to try it again (S02.8).
    if (!context.session.signedIn || search.link === "unchecked") return;
    if (search.join) throw redirect({ to: JOIN_ROUTE, params: { token: search.join } });
    if (search.next) throw redirect({ href: search.next });
    throw redirect({ to: LANDING_PATH });
  },
  component: function SignIn() {
    const { auth, joining } = signInRoute.useRouteContext();
    const { link, join, next } = signInRoute.useSearch();
    const requestSignInLink = join ? (email: string) => joining.signInToJoin(join, email) : (email: string) => auth.requestSignInLink(email, next);
    return <SignInPage requestSignInLink={requestSignInLink} linkProblem={link} intro={join && signInToJoinWords} />;
  },
});

// The leagues pages and Mail, for anyone signed in: in the league frame for someone in a league,
// and outside it, with no league menu, for someone in none (spec/02). Mail is one of them, not a
// league-frame page, because a manager removed from their last league is told so by letter (spec/13).
export const leaguePagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "leaguePages",
  beforeLoad: ({ context, location }) => {
    if (!context.session.signedIn) throw toSignIn(location);
  },
  component: function LeaguePages() {
    const context = leaguePagesRoute.useRouteContext();
    const { unreadMail } = useTopBar();
    return context.session.signedIn && context.session.inLeague ? (
      <LeagueFrame context={context} />
    ) : (
      <LeaguelessFrame unreadMail={unreadMail} onSignOut={context.auth.signOut} notice={scoringNotice(context.patches)} />
    );
  },
  errorComponent: FrameFailed,
});

export const frameRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "frame",
  beforeLoad: ({ context, location }) => {
    if (!context.session.signedIn) throw toSignIn(location);
    if (!context.session.inLeague) throw redirect({ to: LEAGUES_PATH });
  },
  component: function Frame() {
    return <LeagueFrame context={frameRoute.useRouteContext()} />;
  },
  errorComponent: FrameFailed,
});
