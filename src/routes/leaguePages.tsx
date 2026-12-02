import type { ComponentProps, ComponentType } from "react";
import { createRoute, redirect, useParams } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { AdminHeader } from "../admin/AdminHeader";
import { AdminPage } from "../admin/AdminPage";
import { AvailabilityTab } from "../admin/AvailabilityTab";
import { FeedbackTab } from "../admin/FeedbackTab";
import { FeedsPage } from "../admin/FeedsPage";
import { GuideTab } from "../admin/GuideTab";
import { ADMIN_AVAILABILITY_PATH, ADMIN_FEEDBACK_PATH, ADMIN_FEEDS_PATH, ADMIN_GUIDE_PATH, ADMIN_PATH, ADMIN_SCORING_PATH } from "../admin/paths";
import { FeedbackPage } from "../feedback/FeedbackPage";
import { FEEDBACK_PATH } from "../feedback/paths";
import { MAIL_PATH, PREMIER_LEAGUE_PATH, SCOUTING_PATH } from "../frame/menu";
import { GameweeksRoute } from "../gameweeks/GameweeksRoute";
import type { HomeSeam } from "../home/seam";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { startersNeedingYou } from "../shared/words";
import { GAMEWEEKS_ROUTE } from "../gameweeks/paths";
import { InvitesPage } from "../joining/InvitesPage";
import { JoinPage } from "../joining/JoinPage";
import { INVITES_ROUTE, JOIN_ROUTE } from "../joining/paths";
import { LeaguesPage } from "../leagues/LeaguesPage";
import { NewLeaguePage } from "../leagues/NewLeaguePage";
import { LEAGUES_PATH, NEW_LEAGUE_PATH } from "../leagues/paths";
import { currentLeagueOf, leagueIn, leagueRunBy, runs } from "../leagues/access";
import { SETTINGS_ROUTE } from "../leagueSettings/paths";
import { SettingsPage } from "../leagueSettings/SettingsPage";
import { MailPage, leaguesToWriteFrom } from "../mail/MailPage";
import { mailSearchOf } from "../mail/paths";
import { PatchNotesPage } from "../patches/PatchNotesPage";
import { PATCH_NOTES_PATH } from "../patches/paths";
import { OTHER_TEAM_ROUTE } from "../myTeam/paths";
import { OtherTeamPage } from "../myTeam/OtherTeamPage";
import { PLAYER_CARD_ROUTE } from "../playerCard/paths";
import { ClubPage } from "../premierLeague/ClubPage";
import { CLUB_ROUTE, clubSearchOf } from "../premierLeague/paths";
import type { Session } from "../signIn/seam";
import { PlayerCardPage } from "../playerCard/PlayerCardPage";
import { SCORING_ROUTE } from "../scoring/paths";
import { ScoringPage, ScoringTab } from "../scoring/ScoringPage";
import { SQUADS_ROUTE } from "../squads/paths";
import { SquadsPage } from "../squads/SquadsPage";
import { adminOnly, CODE_DIGITS, leaguePagesRoute, membersOnly, runnersOnly, type ShellContext } from "./root";

// The pages under root.tsx's leaguePagesRoute, for anyone signed in, in a league or not.

const leaguesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: LEAGUES_PATH,
  component: function Leagues() {
    const { session, leagues, joining } = leaguesRoute.useRouteContext();
    return session.signedIn ? (
      <LeaguesPage
        email={session.email}
        isAdmin={session.isAdmin}
        leagues={session.leagues}
        leaguesCut={session.leaguesCut === true}
        switchableLeagueIds={session.switchableLeagueIds}
        currentLeagueId={session.currentLeagueId}
        actions={leagues}
        joining={joining}
      />
    ) : null;
  },
});

const newLeagueRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: NEW_LEAGUE_PATH,
  beforeLoad: adminOnly,
  component: function NewLeague() {
    return <NewLeaguePage createLeague={newLeagueRoute.useRouteContext({ select: (context) => context.leagues.createLeague })} />;
  },
});

const mailRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: MAIL_PATH,
  validateSearch: mailSearchOf,
  component: function MailScreen() {
    const { mail, session, home } = mailRoute.useRouteContext();
    const { letter } = mailRoute.useSearch();
    const leagueId = currentLeagueOf(session)?.leagueId ?? null;
    const page = {
      mail,
      writableLeagues: leaguesToWriteFrom(session),
      leaguesCut: session.signedIn && session.leaguesCut === true,
      opened: letter,
    };
    // Keyed by the league, so a switch in the top bar starts Mail afresh (S16.1).
    return leagueId === null ? (
      <MailPage {...page} leagueId={null} starters={[]} />
    ) : (
      <LeagueMail key={leagueId} {...page} leagueId={leagueId} home={home} />
    );
  },
});

/** Mail in a league, its Needs you with the manager's doubtful or out starters (S16.7), read as
 *  league home reads them, so the two list the same. */
function LeagueMail({
  home,
  leagueId,
  ...page
}: Omit<ComponentProps<typeof MailPage>, "starters" | "leagueId"> & { home: HomeSeam; leagueId: Id<"leagues"> }) {
  const now = useMinute();
  const flagged = useLastLoaded(home.useLeagueHome(leagueId, now), leagueId)?.yours?.lineup?.flagged ?? [];
  return <MailPage {...page} leagueId={leagueId} starters={startersNeedingYou(flagged)} />;
}

/** The seams of the pages a league's runners open from its row on Your leagues. */
type RunnerSeams = Pick<ShellContext, "gameweeks" | "squads" | "leagueSettings">;

/** A page of one league's for whoever runs it, at `path`: `Page` is given the league in the address
 *  and its seam from the context. The guard lets in only someone who runs the league; should they
 *  stop while here, this shows nothing until the guard sends them on. */
function runnersPage<Seam extends keyof RunnerSeams, Path extends `${string}/$leagueId/${string}`>(
  path: Path,
  seam: Seam,
  Page: ComponentType<{ league: LeagueSummary; seam: RunnerSeams[Seam]; inCurrentLeague: boolean }>,
) {
  const route = createRoute({
    getParentRoute: () => leaguePagesRoute,
    path,
    beforeLoad: runnersOnly,
    component: function RunnersPage() {
      const context = route.useRouteContext();
      // Read loosely: the registered router can't look up a generic Path, and every Path has $leagueId.
      const { leagueId } = useParams({ strict: false });
      const league = leagueId === undefined ? undefined : leagueRunBy(context.session, leagueId);
      // Whether it's the league the app is in, whose frame pages (the draft room) a page may link to.
      const inCurrentLeague = currentLeagueOf(context.session)?.leagueId === leagueId;
      return league ? <Page league={league} seam={context[seam]} inCurrentLeague={inCurrentLeague} /> : null;
    },
  });
  return route;
}

const gameweeksRoute = runnersPage(GAMEWEEKS_ROUTE, "gameweeks", GameweeksRoute); // #74
const squadsRoute = runnersPage(SQUADS_ROUTE, "squads", SquadsPage); // #31
const settingsRoute = runnersPage(SETTINGS_ROUTE, "leagueSettings", SettingsPage); // League settings

// Feedback to the admin (#357), from the top bar's link on either frame.
const feedbackRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: FEEDBACK_PATH,
  component: function Feedback() {
    return <FeedbackPage send={feedbackRoute.useRouteContext({ select: (context) => context.feedback.send })} />;
  },
});

// The patch notes (#356), from the banner's link and Player scoring's, for anyone signed in.
const patchNotesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: PATCH_NOTES_PATH,
  component: function PatchNotes() {
    return <PatchNotesPage seam={patchNotesRoute.useRouteContext({ select: (context) => context.patches })} />;
  },
});

// A player's card (#381), for anyone in the league, opened from his name. A code that isn't a
// number names no player, so it goes to Scouting.
const playerCardRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: PLAYER_CARD_ROUTE,
  beforeLoad: ({ context, params }) => {
    membersOnly({ context, params });
    if (!CODE_DIGITS.test(params.playerCode)) throw redirect({ to: SCOUTING_PATH });
  },
  component: function PlayerCard() {
    const context = playerCardRoute.useRouteContext();
    const { leagueId, playerCode } = playerCardRoute.useParams();
    const league = leagueIn(context.session, leagueId);
    if (!league) return null;
    return (
      <PlayerCardPage
        // Keyed by the player, so going from one card to another starts afresh.
        key={playerCode}
        league={league}
        runs={runs(league)}
        playerCode={Number(playerCode)}
        seam={context.playerCard}
      />
    );
  },
});

// Another team's squad, read-only (#1027), for anyone in the league, opened from its name as a
// player's owner on his card.
const otherTeamRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: OTHER_TEAM_ROUTE,
  // Wrapped, so the route's params come from its path, not from membersOnly's argument.
  beforeLoad: ({ context, params }) => membersOnly({ context, params }),
  component: function OtherTeam() {
    const context = otherTeamRoute.useRouteContext();
    const { leagueId, teamId } = otherTeamRoute.useParams();
    const league = leagueIn(context.session, leagueId);
    // The address names the team; the server refuses one outside the league.
    return league ? <OtherTeamPage key={teamId} league={league} teamId={teamId as Id<"teams">} seam={context.myTeam} /> : null;
  },
});

/** The league a club's page reads: the one its address names, if the person has a part in it (or is
 *  the admin), else the one the app is in. */
const clubLeagueOf = (session: Session, named: string | undefined) => (named === undefined ? undefined : leagueIn(session, named)) ?? currentLeagueOf(session);

// A real club's page (#1936; spec/18, Club pages), opened from a club's name wherever it shows
// (S18.6), so with the leagues pages: a player's card names its league in the link, and the admin,
// in no league, reaches it from there too. Under Football's address, whose tab stays lit in a league's
// frame. A code that isn't a number names no club, so it goes to Football; with no league to read,
// it goes back to their leagues.
const clubRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: CLUB_ROUTE,
  validateSearch: clubSearchOf,
  beforeLoad: ({ context, params, search }) => {
    if (!CODE_DIGITS.test(params.clubCode)) throw redirect({ to: PREMIER_LEAGUE_PATH });
    if (!clubLeagueOf(context.session, search.league)) throw redirect({ to: LEAGUES_PATH });
  },
  component: function Club() {
    const { session, premierLeague } = clubRoute.useRouteContext();
    const code = Number(clubRoute.useParams().clubCode);
    const league = clubLeagueOf(session, clubRoute.useSearch().league);
    // Keyed by the club and the league, so going to another club or switching league starts afresh.
    return league ? <ClubPage key={`${league.leagueId}/${code}`} league={league} seam={premierLeague} clubCode={code} /> : null;
  },
});

// Player scoring (#30): the site's scoring, which anyone in the league reads; the admin edits it on
// his dashboard's Scoring tab (spec/14, Who owns it; S14.35).
const scoringRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: SCORING_ROUTE,
  beforeLoad: membersOnly,
  component: function Scoring() {
    const context = scoringRoute.useRouteContext();
    const league = leagueIn(context.session, scoringRoute.useParams().leagueId);
    return league ? <ScoringPage league={league} seam={context.scoring} /> : null;
  },
});

/** The seams of the admin's dashboard tabs. */
type AdminSeams = Pick<ShellContext, "admin" | "feedback" | "scoring" | "guide">;

/** A tab of the admin's dashboard at `path`, his alone: `Page` is given its seam, selected from the
 *  context so the tab re-renders only when that seam changes. */
function adminPage<Seam extends keyof AdminSeams, Path extends string>(path: Path, seam: Seam, Page: ComponentType<{ seam: AdminSeams[Seam] }>) {
  const route = createRoute({
    getParentRoute: () => leaguePagesRoute,
    path,
    beforeLoad: adminOnly,
    component: function AdminTab() {
      const selected = route.useRouteContext({ select: (context) => context[seam] });
      return <Page seam={selected} />;
    },
  });
  return route;
}

const adminRoute = adminPage(ADMIN_PATH, "admin", AdminPage); // The admin's dashboard (#87)
// Its Scoring tab, the rules editor (S14.35)
const adminScoringRoute = adminPage(ADMIN_SCORING_PATH, "scoring", ({ seam }) => <ScoringTab seam={seam} header={<AdminHeader />} />);
const adminFeedsRoute = adminPage(ADMIN_FEEDS_PATH, "admin", FeedsPage); // Its feeds tab (#35)
const adminFeedbackRoute = adminPage(ADMIN_FEEDBACK_PATH, "feedback", FeedbackTab); // Its Feedback tab (#357)
const adminAvailabilityRoute = adminPage(ADMIN_AVAILABILITY_PATH, "admin", AvailabilityTab); // Its Availability tab (#1209)
const adminGuideRoute = adminPage(ADMIN_GUIDE_PATH, "guide", GuideTab); // Its Guide tab (spec/23 S23.13)

// Joining a league (#73): a league's invites and join requests, for its runners, and its invite
// link, which a signed-out visitor reaches through sign-in.
const invitesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: INVITES_ROUTE,
  beforeLoad: runnersOnly,
  component: function Invites() {
    const joining = invitesRoute.useRouteContext({ select: (context) => context.joining });
    return <InvitesPage leagueId={invitesRoute.useParams().leagueId} joining={joining} />;
  },
});

const joinRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: JOIN_ROUTE,
  component: function Join() {
    const joining = joinRoute.useRouteContext({ select: (context) => context.joining });
    return <JoinPage token={joinRoute.useParams().token} joining={joining} />;
  },
});

export const leaguePagesChildren = [leaguesRoute, newLeagueRoute, mailRoute, invitesRoute, joinRoute, gameweeksRoute, squadsRoute, scoringRoute, playerCardRoute, clubRoute, otherTeamRoute, settingsRoute, adminRoute, adminScoringRoute, adminFeedsRoute, adminFeedbackRoute, adminAvailabilityRoute, adminGuideRoute, feedbackRoute, patchNotesRoute];
