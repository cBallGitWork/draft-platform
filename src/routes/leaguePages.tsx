import type { ComponentProps, ComponentType } from "react";
import { createRoute, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { EMAIL_CHANGE_PARAM } from "../../convex/signIn/nextPath";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { AccountPage } from "../account/AccountPage";
import { whyCannotDelete } from "../account/cannotDelete";
import { ACCOUNT_PATH, accountSearchOf } from "../account/paths";
import { ACCOUNT_TITLE } from "../account/words";
import { MAIL_PATH, PREMIER_LEAGUE_PATH, SCOUTING_PATH } from "../frame/menu";
import { GameweeksRoute } from "../gameweeks/GameweeksRoute";
import type { HomeSeam } from "../home/seam";
import { useMinute } from "../shared/useMinute";
import { startersNeedingYou } from "../shared/words";
import { GAMEWEEKS_ROUTE } from "../gameweeks/paths";
import { InvitesPage } from "../joining/InvitesPage";
import { JoinPage } from "../joining/JoinPage";
import { INVITES_ROUTE, invitesSearchOf, JOIN_ROUTE } from "../joining/paths";
import { LeaguesPage } from "../leagues/LeaguesPage";
import { NewLeaguePage } from "../leagues/NewLeaguePage";
import { LEAGUES_PATH, NEW_LEAGUE_PATH } from "../leagues/paths";
import { currentLeagueOf, leagueIn, leagueRunBy, runs } from "../leagues/access";
import { SETTINGS_ROUTE, settingsPath } from "../leagueSettings/paths";
import { SettingsPage } from "../leagueSettings/SettingsPage";
import { MailPage, leaguesToWriteFrom } from "../mail/MailPage";
import { mailSearchOf } from "../mail/paths";
import { OTHER_TEAM_ROUTE, OTHER_TEAM_SETTINGS_ROUTE } from "../myTeam/paths";
import { OtherTeamPage } from "../myTeam/OtherTeamPage";
import { OtherTeamSettingsPage } from "../myTeam/SettingsPage";
import { TEAM_SETTINGS_TITLE } from "../myTeam/words";
import { PLAYER_CARD_ROUTE, playerCardSearchOf } from "../playerCard/paths";
import { ClubPage } from "../premierLeague/ClubPage";
import { CLUB_ROUTE, clubSearchOf } from "../premierLeague/paths";
import type { Session } from "../signIn/seam";
import { PlayerCardPage } from "../playerCard/PlayerCardPage";
import { SCORING_ROUTE } from "../scoring/paths";
import { ScoringPage } from "../scoring/ScoringPage";
import { SQUADS_ROUTE } from "../squads/paths";
import { SquadsPage } from "../squads/SquadsPage";
import { CLUB_TITLE } from "../premierLeague/words";
import { GAMEWEEKS_TITLE } from "../gameweeks/words";
import { INVITES_TITLE, joinPageWords } from "../joining/words";
import { LEAGUES_TITLE, NEW_LEAGUE_TITLE } from "../leagues/words";
import { SETTINGS_TITLE } from "../leagueSettings/words";
import { SQUAD_TITLE } from "../myTeam/squad/words";
import { PLAYER_TITLE } from "../playerCard/words";
import { SCORING_TITLE } from "../scoring/words";
import { MAIL_TITLE } from "../shared/words";
import { SQUADS_TITLE } from "../squads/words";
import { adminPagesChildren } from "./adminPages";
import { sitePagesChildren } from "./sitePages";
import { adminOnly, CODE_DIGITS, leaguePagesRoute, membersOnly, runnersOnly, titled, type ShellContext } from "./root";

// The pages under root.tsx's leaguePagesRoute, for anyone signed in, in a league or not.

const leaguesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: LEAGUES_PATH,
  head: titled(LEAGUES_TITLE),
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
  head: titled(NEW_LEAGUE_TITLE),
  beforeLoad: adminOnly,
  component: function NewLeague() {
    return <NewLeaguePage createLeague={newLeagueRoute.useRouteContext({ select: (context) => context.leagues.createLeague })} />;
  },
});

const mailRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: MAIL_PATH,
  head: titled(MAIL_TITLE),
  validateSearch: mailSearchOf,
  component: function MailScreen() {
    const { mail, session, home } = mailRoute.useRouteContext();
    const { letter } = mailRoute.useSearch();
    const leagueId = currentLeagueOf(session)?.leagueId ?? null;
    const page = {
      mail,
      writableLeagues: leaguesToWriteFrom(session),
      leaguesCut: session.signedIn && session.leaguesCut === true,
      inLeague: (id: Id<"leagues">) => leagueIn(session, id) !== undefined,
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

/** Mail in a league, its Needs you with the manager's doubtful or out starters (S16.7), found as
 *  league home finds them, so the two list the same. */
function LeagueMail({
  home,
  leagueId,
  ...page
}: Omit<ComponentProps<typeof MailPage>, "starters" | "leagueId"> & { home: HomeSeam; leagueId: Id<"leagues"> }) {
  const now = useMinute();
  const flagged = home.useFlaggedStarters(leagueId, now) ?? [];
  return <MailPage {...page} leagueId={leagueId} starters={startersNeedingYou(flagged)} />;
}

/** The seams of the pages a league's runners open from its row on Your leagues. */
type RunnerSeams = Pick<ShellContext, "gameweeks" | "squads" | "leagueSettings">;

/** A page of one league's at `path`, titled `title`, given the league and its seam: for whoever runs it, or with `members`
 *  anyone in it (S03.12). Should they stop while here, it shows nothing until the guard sends them on. */
function runnersPage<Seam extends keyof RunnerSeams, Path extends `${string}/$leagueId/${string}`>(
  path: Path,
  title: string,
  seam: Seam,
  Page: ComponentType<{ league: LeagueSummary; seam: RunnerSeams[Seam]; inCurrentLeague: boolean }>,
  members = false,
) {
  const route = createRoute({
    getParentRoute: () => leaguePagesRoute,
    path,
    head: titled(title),
    beforeLoad: members ? membersOnly : runnersOnly,
    component: function RunnersPage() {
      const context = route.useRouteContext();
      // Read loosely: the registered router can't look up a generic Path, and every Path has $leagueId.
      const { leagueId } = useParams({ strict: false });
      const league = leagueId === undefined ? undefined : (members ? leagueIn : leagueRunBy)(context.session, leagueId);
      // Whether it's the league the app is in, whose frame pages (the draft room) a page may link to.
      const inCurrentLeague = currentLeagueOf(context.session)?.leagueId === leagueId;
      // Keyed by the league, so a switch in the top bar starts the page afresh, as CurrentLeague does.
      return league ? <Page key={leagueId} league={league} seam={context[seam]} inCurrentLeague={inCurrentLeague} /> : null;
    },
  });
  return route;
}

const gameweeksRoute = runnersPage(GAMEWEEKS_ROUTE, GAMEWEEKS_TITLE, "gameweeks", ({ league, seam, inCurrentLeague }) => (
  <GameweeksRoute league={league} seam={seam} settingsPath={settingsPath(league.leagueId)} claimsLink={inCurrentLeague} />
)); // #74
const squadsRoute = runnersPage(SQUADS_ROUTE, SQUADS_TITLE, "squads", SquadsPage); // #31
const settingsRoute = runnersPage(SETTINGS_ROUTE, SETTINGS_TITLE, "leagueSettings", SettingsPage, true); // League settings, read by every manager (S03.12)

// A manager's own account (spec/25), from the top bar's link beside Sign out on either frame.
const accountRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: ACCOUNT_PATH,
  head: titled(ACCOUNT_TITLE),
  validateSearch: accountSearchOf,
  component: function Account() {
    const { session, auth } = accountRoute.useRouteContext();
    const { [EMAIL_CHANGE_PARAM]: linkToken } = accountRoute.useSearch();
    const navigate = useNavigate();
    return session.signedIn ? (
      <AccountPage
        displayName={session.displayName}
        email={session.email}
        emailsOff={session.emailsOff}
        cannotDelete={whyCannotDelete(session.leagues)}
        {...auth}
        emailLink={linkToken === undefined ? undefined : { token: linkToken, confirm: auth.confirmEmailChange, done: () => void navigate({ to: ACCOUNT_PATH, search: {}, replace: true }) }}
      />
    ) : null;
  },
});

// A player's card (#381), for anyone in the league, opened from his name. A code that isn't a
// number names no player, so it goes to Scouting.
const playerCardRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: PLAYER_CARD_ROUTE,
  head: titled(PLAYER_TITLE),
  validateSearch: playerCardSearchOf,
  beforeLoad: ({ context, params }) => {
    membersOnly({ context, params });
    if (!CODE_DIGITS.test(params.playerCode)) throw redirect({ to: SCOUTING_PATH });
  },
  component: function PlayerCard() {
    const context = playerCardRoute.useRouteContext();
    const { leagueId, playerCode } = playerCardRoute.useParams();
    const { match } = playerCardRoute.useSearch();
    const league = leagueIn(context.session, leagueId);
    if (!league) return null;
    // Keyed by the league and the player, so switching league or going to another card starts afresh; on the match the address names (S12.37).
    return <PlayerCardPage key={`${leagueId}/${playerCode}`} league={league} runs={runs(league)} playerCode={Number(playerCode)} match={match} seam={context.playerCard} />;
  },
});

// Another team's squad, read-only (#1027), for anyone in the league, opened from its name as a
// player's owner on his card.
const otherTeamRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: OTHER_TEAM_ROUTE,
  head: titled(SQUAD_TITLE),
  // Wrapped, so the route's params come from its path, not from membersOnly's argument.
  beforeLoad: ({ context, params }) => membersOnly({ context, params }),
  component: function OtherTeam() {
    const context = otherTeamRoute.useRouteContext();
    const { leagueId, teamId } = otherTeamRoute.useParams();
    const league = leagueIn(context.session, leagueId);
    // The address names the team; the server refuses one outside the league.
    return league ? <OtherTeamPage key={teamId} league={league} teamId={teamId as Id<"teams">} seam={context.myTeam} isAdmin={context.session.signedIn && context.session.isAdmin} /> : null;
  },
});

// Another team's name and colours, for the admin alone (spec/15, The admin; #3422), opened from its page.
const otherTeamSettingsRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: OTHER_TEAM_SETTINGS_ROUTE,
  head: titled(TEAM_SETTINGS_TITLE),
  beforeLoad: ({ context, params }) => {
    adminOnly({ context });
    membersOnly({ context, params });
  },
  component: function OtherTeamSettings() {
    const context = otherTeamSettingsRoute.useRouteContext();
    const { leagueId, teamId } = otherTeamSettingsRoute.useParams();
    const league = leagueIn(context.session, leagueId);
    return league ? <OtherTeamSettingsPage key={teamId} league={league} teamId={teamId as Id<"teams">} seam={context.myTeam} /> : null;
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
  head: titled(CLUB_TITLE),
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
  head: titled(SCORING_TITLE),
  beforeLoad: membersOnly,
  component: function Scoring() {
    const context = scoringRoute.useRouteContext();
    const league = leagueIn(context.session, scoringRoute.useParams().leagueId);
    return league ? <ScoringPage league={league} seam={context.scoring} /> : null;
  },
});

// Joining a league (#73): a league's invites and join requests, for its runners, and its invite
// link, which a signed-out visitor reaches through sign-in.
const invitesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: INVITES_ROUTE,
  head: titled(INVITES_TITLE),
  validateSearch: invitesSearchOf,
  beforeLoad: runnersOnly,
  component: function Invites() {
    const joining = invitesRoute.useRouteContext({ select: (context) => context.joining });
    const { leagueId } = invitesRoute.useParams();
    const { team } = invitesRoute.useSearch();
    // Keyed by the league, so a switch in the top bar starts the page afresh.
    return <InvitesPage key={leagueId} leagueId={leagueId} joining={joining} team={team} />;
  },
});

const joinRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: JOIN_ROUTE,
  head: titled(joinPageWords.title),
  component: function Join() {
    const joining = joinRoute.useRouteContext({ select: (context) => context.joining });
    return <JoinPage token={joinRoute.useParams().token} joining={joining} />;
  },
});

export const leaguePagesChildren = [leaguesRoute, newLeagueRoute, mailRoute, invitesRoute, joinRoute, gameweeksRoute, squadsRoute, scoringRoute, playerCardRoute, clubRoute, otherTeamRoute, otherTeamSettingsRoute, settingsRoute, ...adminPagesChildren, accountRoute, ...sitePagesChildren];
